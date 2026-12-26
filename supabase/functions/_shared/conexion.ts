// Conexión de la cuenta que cobra, con OAuth de Mercado Pago. La persona autoriza en
// la página de Mercado Pago: acá nunca llegan su correo ni su contraseña.
import { cifrar, descifrar } from "./cifrado.ts";
import { ErrorMercadoPago } from "./mercadopago.ts";
import { type ConexionMp, ErrorNegocio, type Rpc } from "./tipos.ts";

interface Credencial { cuenta: string; acceso: string; refresco: string | null; vence: string }
interface Permisos { access_token: string; refresh_token?: string; expires_in: number; user_id: number | string; live_mode?: boolean }

const DIA = 86_400_000;
const API = "https://api.mercadopago.com";

export interface DatosApp {
  rpc: Rpc;
  clientId: () => string;
  clientSecret: () => string;
  /** Dirección fija, igual a la cargada en la aplicación de Mercado Pago. */
  retorno: () => string;
  /** Credencial de prueba. Si está cargada, la app entera pasa a modo de prueba y no usa la cuenta conectada:
   *  Mercado Pago no deja cobrarle a una cuenta de prueba desde la aplicación de una cuenta real. */
  tokenPrueba?: () => string | undefined;
  buscar?: typeof fetch;
}

export class Conexion implements ConexionMp {
  private actual?: Promise<{ token: string; acceso: string }>;
  constructor(private d: DatosApp) {}

  get modoPrueba() { return Boolean(this.d.tokenPrueba?.()); }
  /** Si por error se cargara una credencial real, no se cobra. */
  private async leerPrueba() {
    const token = this.d.tokenPrueba!()!;
    const yo = await this.pedir("/users/me", { headers: { Authorization: `Bearer ${token}` } });
    if (!yo.tags?.includes("test_user")) throw new ErrorNegocio("credencial_no_es_de_prueba", 503);
    return { token, acceso: "" };
  }

  private async pedir(ruta: string, init: RequestInit) {
    const r = await (this.d.buscar ?? fetch)(API + ruta, { ...init, signal: AbortSignal.timeout(8000) });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) throw new ErrorMercadoPago(r.status, String(datos.error ?? datos.message ?? "sin detalle").slice(0, 200));
    return datos;
  }
  private permisos(cuerpo: Record<string, string>): Promise<Permisos> {
    return this.pedir("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ client_id: this.d.clientId(), client_secret: this.d.clientSecret(), ...cuerpo }),
    });
  }
  private async guardable(p: Permisos) {
    if (!p.access_token || !p.user_id || !(p.expires_in > 0)) throw new Error("Mercado Pago devolvió permisos incompletos");
    return {
      p_acceso: await cifrar(p.access_token, this.d.clientSecret()),
      p_refresco: p.refresh_token ? await cifrar(p.refresh_token, this.d.clientSecret()) : null,
      p_vence: new Date(Date.now() + p.expires_in * 1000).toISOString(),
    };
  }

  /** Página de Mercado Pago donde la persona autoriza. */
  direccion(estado: string) {
    const q = new URLSearchParams({ client_id: this.d.clientId(), response_type: "code", platform_id: "mp", state: estado, redirect_uri: this.d.retorno() });
    return `https://auth.mercadopago.com/authorization?${q}`;
  }

  /** Cambia el código de un solo uso por los permisos y los guarda cifrados. */
  async canjear(usuarioId: string, codigo: string) {
    const p = await this.permisos({ grant_type: "authorization_code", code: codigo, redirect_uri: this.d.retorno() });
    // El nombre es solo para reconocer la cuenta en el panel.
    const yo = await this.pedir("/users/me", { headers: { Authorization: `Bearer ${p.access_token}` } }).catch(() => ({}));
    await this.d.rpc("guardar_conexion_mp", {
      p_user: usuarioId, p_cuenta: String(p.user_id), p_nombre: String(yo.nickname ?? "").slice(0, 80), p_prueba: p.live_mode === false,
      ...await this.guardable(p),
    });
  }

  private async leer() {
    const c = await this.d.rpc<Credencial | null>("credencial_mp");
    if (!c) throw new ErrorNegocio("cobro_no_conectado", 503);
    const falta = Date.parse(c.vence) - Date.now();
    if (falta < 30 * DIA && c.refresco && await this.d.rpc<boolean>("reservar_renovacion_mp")) {
      try {
        const p = await this.permisos({ grant_type: "refresh_token", refresh_token: await descifrar(c.refresco, this.d.clientSecret()) });
        const g = await this.guardable(p);
        await this.d.rpc("renovar_conexion_mp", { p_cuenta: c.cuenta, p_anterior: c.acceso, ...g });
        return { token: p.access_token, acceso: g.p_acceso };
      } catch (e) {
        // El permiso vigente sigue sirviendo: se vuelve a intentar más tarde.
        console.error("No se pudo renovar la conexión de Mercado Pago:", String(e));
      }
    }
    if (falta <= 0) throw new ErrorNegocio("cobro_no_conectado", 503);
    return { token: await descifrar(c.acceso, this.d.clientSecret()), acceso: c.acceso };
  }
  private vigente() {
    return this.actual ??= (this.modoPrueba ? this.leerPrueba() : this.leer()).catch((e) => { this.actual = undefined; throw e; });
  }

  token = async () => (await this.vigente()).token;
  exigir = async () => { await this.vigente(); };
  /** Mercado Pago dejó de aceptar el permiso: el panel pide volver a conectar. */
  rechazada = async () => { await this.d.rpc("marcar_conexion_mp", { p_acceso: (await this.vigente()).acceso, p_caida: true }); };

  /** Pregunta a Mercado Pago si la conexión sigue viva y deja anotada la respuesta. */
  comprobar = async (): Promise<boolean | null> => {
    try {
      const { token, acceso } = await this.vigente();
      await this.pedir("/users/me", { headers: { Authorization: `Bearer ${token}` } });
      await this.d.rpc("marcar_conexion_mp", { p_acceso: acceso, p_caida: false });
      return true;
    } catch (e) {
      if (e instanceof ErrorMercadoPago && e.estado === 401) { await this.rechazada(); return false; }
      return null; // Sin conexión o sin respuesta clara: no se cambia nada.
    }
  };
}
