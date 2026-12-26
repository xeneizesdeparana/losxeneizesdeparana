import { beforeAll, describe, expect, it } from "vitest";
import { Conexion } from "../supabase/functions/_shared/conexion.ts";
import { MercadoPago } from "../supabase/functions/_shared/mercadopago.ts";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { conexionMp } from "../supabase/functions/conexion-mp/manejador.ts";
import { retornoMp } from "../supabase/functions/conexion-mp-retorno/manejador.ts";
import { mantenimiento } from "../supabase/functions/mantenimiento/manejador.ts";
import { pagoManual } from "../supabase/functions/pago-manual/manejador.ts";
import { suscripcion } from "../supabase/functions/suscripcion/manejador.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>, general: any, tesoreria: any, sinBloque: any;
let cuenta = 555, serie = 0, valido = true, tokenPrueba: string | undefined;
const pedidos: any[] = [], usados = new Set<string>();
const LLAVE = "ficticia";
/** Doble de OAuth: cada código y cada permiso de renovación sirve una sola vez. */
const buscar: typeof fetch = async (url, init) => {
  const ruta = new URL(String(url)).pathname, ok = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status });
  if (ruta === "/oauth/token") {
    const c = JSON.parse(String(init!.body)), pase = c.code ?? c.refresh_token;
    pedidos.push(c);
    if (c.client_secret !== LLAVE || usados.has(pase)) return ok({ error: "invalid_grant" }, 400);
    usados.add(pase);
    const n = ++serie;
    return ok({ access_token: `acceso-${n}`, refresh_token: `renueva-${n}`, expires_in: 180 * 86400, user_id: cuenta, live_mode: true });
  }
  return valido ? ok({ id: cuenta, nickname: `PENA${cuenta}`, tags: new Headers(init!.headers).get("authorization") === "Bearer de-prueba" ? ["test_user"] : ["normal"] }) : ok({ message: "invalid token" }, 401);
};
const con = () => new Conexion({ rpc: e.rpc, clientId: () => "123", clientSecret: () => LLAVE, retorno: () => "https://x.test/retorno", tokenPrueba: () => tokenPrueba, buscar });
const pedir = (quien: any, accion: string) => conexionMp({ ...quien.ctx, conexion: con() }, con(), true, { accion }) as Promise<any>;
const iniciar = async (quien: any) => new URL((await pedir(quien, "iniciar")).url);
const volver = async (q: string) => new URL((await retornoMp(e.rpc, con(), "https://pena.test/app/", new Request(`https://x.test/retorno?${q}`))).headers.get("location")!);
const conectar = async (quien: any, codigo: string = crypto.randomUUID()) =>
  (await volver(`code=${codigo}&state=${(await iniciar(quien)).searchParams.get("state")}`)).searchParams.get("r");
const correo = async (id: string) => (await e.filas("select email from auth.users where id=$1", [id]))[0].email;
const guardada = async () => (await e.filas("select * from conexion_mp"))[0];
const nombrar = async (...permisos: string[]) => {
  const x = await e.registrar("Persona");
  await administracion(general.ctx, { accion: "nombrar_administrador", email: await correo(x.userId), permisos });
  return x;
};

beforeAll(async () => {
  e = await crearEntorno();
  general = await e.registrar("General");
  await e.rpc("hacer_administrador", { p_email: await correo(general.userId) });
  tesoreria = await nombrar("pagos", "mercado_pago");
  sinBloque = await nombrar("pagos", "cambios");
}, 60_000);

describe("conexión de Mercado Pago", () => {
  it("sin cuenta conectada no se puede pagar por la app y no queda nada a medias", async () => {
    const a = await e.afiliado(), [c] = await e.cuotas(a.id), ctx = { ...a.ctx, conexion: con() };
    await expect(pagoManual(ctx, { cuota_id: c.id })).rejects.toThrow("cobro_no_conectado");
    await expect(suscripcion(ctx, { accion: "crear", email: "a@b.test" })).rejects.toThrow("cobro_no_conectado");
    expect(await e.pagos(a.id)).toHaveLength(0);
    expect(await mantenimiento(ctx)).toMatchObject({ ordenes: 0, errores: 0 });
  });
  it("solo inicia quien tiene el bloque; la general mira pero no conecta", async () => {
    const afiliado = await e.afiliado();
    for (const x of [general, sinBloque]) await expect(iniciar(x)).rejects.toThrow("sin_permiso");
    await expect(iniciar(afiliado)).rejects.toThrow("no_autorizado");
    await expect(pedir(sinBloque, "estado")).rejects.toThrow("sin_permiso");
    expect(await pedir(general, "estado")).toEqual({ puede_conectar: false, conexion: null, configurada: true });
  });
  it("pide autorizar en Mercado Pago y guarda los permisos cifrados", async () => {
    const u = await iniciar(tesoreria);
    expect(u.origin + u.pathname).toBe("https://auth.mercadopago.com/authorization");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ client_id: "123", response_type: "code", platform_id: "mp", redirect_uri: "https://x.test/retorno" });
    const estado = u.searchParams.get("state");
    expect((await volver(`code=uno&state=${estado}`)).href).toBe("https://pena.test/app/?retorno=mercadopago&r=ok");
    expect(JSON.stringify(await guardada())).not.toMatch(/acceso-\d|renueva-\d/);
    expect(await con().token()).toBe(`acceso-${serie}`);
    const visto = await pedir(tesoreria, "estado");
    expect(visto).toMatchObject({ puede_conectar: true, conexion: { cuenta: "555", nombre: "PENA555", caida: false } });
    expect(JSON.stringify(visto)).not.toContain((await guardada()).acceso);
    // El mismo regreso no sirve dos veces.
    expect((await volver(`code=dos&state=${estado}`)).searchParams.get("r")).toBe("vencido");
  });
  it("en modo de prueba usa esa credencial, lo avisa y no toca la cuenta conectada", async () => {
    const antes = await guardada();
    expect(await pedir(tesoreria, "estado")).not.toHaveProperty("modo_prueba");
    tokenPrueba = "de-prueba";
    try {
      expect(await con().token()).toBe("de-prueba");
      expect((await pedir(tesoreria, "estado")).modo_prueba).toBe(true);
      tokenPrueba = "credencial-real";
      await expect(con().token()).rejects.toThrow("credencial_no_es_de_prueba");
    } finally { tokenPrueba = undefined; }
    expect(await guardada()).toEqual(antes);
    expect(await con().token()).toBe(`acceso-${serie}`);
  });
  it("rechaza regresos inventados, vencidos, cancelados o de quien perdió el permiso", async () => {
    const antes = (await guardada()).acceso, r = async (q: string) => (await volver(q)).searchParams.get("r");
    expect(await r("code=x&state=inventado")).toBe("vencido");
    expect(await r("code=x")).toBe("vencido");
    expect(await r(`error=access_denied&state=${(await iniciar(tesoreria)).searchParams.get("state")}`)).toBe("cancelado");
    const viejo = (await iniciar(tesoreria)).searchParams.get("state");
    await e.filas("update intentos_conexion_mp set creado = now() - interval '16 minutes'");
    expect(await r(`code=x&state=${viejo}`)).toBe("vencido");
    const otra = await nombrar("mercado_pago"), estado = (await iniciar(otra)).searchParams.get("state");
    await administracion(general.ctx, { accion: "quitar_administrador", user_id: otra.userId });
    expect(await r(`code=x&state=${estado}`)).toBe("vencido");
    expect((await guardada()).acceso).toBe(antes);
  });
  it("nadie lee la conexión desde el navegador", async () => {
    for (const x of [general, tesoreria]) for (const t of ["conexion_mp", "intentos_conexion_mp"])
      await expect(e.como(x.userId, `select * from ${t}`)).rejects.toThrow(/permission denied/);
    await expect(e.como(tesoreria.userId, "select credencial_mp()")).rejects.toThrow(/permission denied/);
  });
  it("renueva antes de que venza, una sola vez aunque haya pedidos a la vez", async () => {
    await e.filas("update conexion_mp set vence = now() + interval '20 days'");
    const n = pedidos.length, tokens = await Promise.all([con().token(), con().token(), con().token()]);
    expect(pedidos.slice(n).map((p) => p.grant_type)).toEqual(["refresh_token"]);
    expect(tokens).toContain(`acceso-${serie}`);
    expect(await con().token()).toBe(`acceso-${serie}`);
    expect(new Date((await guardada()).vence).getTime()).toBeGreaterThan(Date.now() + 170 * 86_400_000);
  });
  it("si Mercado Pago deja de aceptarla, el panel lo muestra; al volver a conectar se arregla", async () => {
    valido = false;
    const c = con(), mp = new MercadoPago(c.token, buscar, undefined, c.rechazada);
    await expect(mp.obtenerOrden("ORD1")).rejects.toThrow("401");
    expect((await pedir(general, "estado")).conexion.caida).toBe(true);
    valido = true;
    expect(await conectar(tesoreria)).toBe("ok");
    expect((await pedir(general, "estado")).conexion.caida).toBe(false);
  });
  it("no cambia de cuenta ni desconecta con cobros en marcha", async () => {
    const a = await e.afiliado(), [c] = await e.cuotas(a.id);
    const p = await pagoManual({ ...a.ctx, conexion: con() }, { cuota_id: c.id }) as any;
    cuenta = 777;
    expect(await conectar(tesoreria)).toBe("cuenta_distinta");
    expect((await guardada()).cuenta).toBe("555");
    await expect(pedir(tesoreria, "desconectar")).rejects.toThrow("cobros_abiertos");
    await e.filas("update pagos set estado = 'cancelado' where id = $1", [p.pago_id]);
    await suscripcion(a.ctx, { accion: "crear", email: "a@b.test" });
    const id = [...e.mp.suscripciones.keys()].at(-1)!;
    e.mp.autorizar(id);
    await e.notificar(a.ctx, "subscription_preapproval", id);
    await expect(pedir(tesoreria, "desconectar")).rejects.toThrow("debitos_activos");
    await suscripcion(a.ctx, { accion: "cancelar" });
    await suscripcion(a.ctx, { accion: "crear", email: "a@b.test" }); // sin terminar: se cancela sola
    await expect(pedir(sinBloque, "desconectar")).rejects.toThrow("sin_permiso");
    await pedir(tesoreria, "desconectar");
    expect(await guardada()).toBeUndefined();
    expect([...e.mp.suscripciones.values()].at(-1).status).toBe("cancelled");
    expect(await conectar(tesoreria)).toBe("ok");
    expect((await guardada()).cuenta).toBe("777");
  });
});

describe("historial", () => {
  it("lo que hace la general lo ve solo la general", async () => {
    const a = await e.afiliado();
    await administracion(general.ctx, { accion: "actualizar", afiliado_id: a.id, nombre: "Privado" });
    const [c] = await e.cuotas(a.id);
    const hoy = (await e.filas("select hoy_argentina()::text as h"))[0].h;
    await administracion(sinBloque.ctx, { accion: "registrar_pago", cuota_id: c.id, medio: "efectivo", fecha: hoy });
    const ver = (q: any) => e.como(q.userId, "select tema, actor_id, de_general from cambios");
    const limitada = await ver(sinBloque), completa = await ver(general);
    expect(limitada.some((x) => x.tema === "pago_registrado")).toBe(true);
    expect(limitada.some((x) => x.actor_id === general.userId || x.de_general)).toBe(false);
    expect(completa.some((x) => x.actor_id === general.userId)).toBe(true);
    expect(completa.length).toBeGreaterThan(limitada.length);
    expect(await ver(tesoreria)).toHaveLength(0);
    expect(limitada.some((x) => x.tema === "mercado_pago_conectado")).toBe(true);
  });
});
