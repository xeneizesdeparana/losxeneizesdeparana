// Mercado Pago vuelve acá después de autorizar. No hay sesión: quién inició la
// conexión se sabe por "state", que es aleatorio, sirve una vez y vence a los 15 minutos.
import type { Conexion } from "../_shared/conexion.ts";
import { ErrorNegocio, type Rpc } from "../_shared/tipos.ts";

export async function retornoMp(rpc: Rpc, con: Conexion, appUrl: string, req: Request): Promise<Response> {
  if (req.method !== "GET") return new Response(null, { status: 405 });
  const q = new URL(req.url).searchParams, codigo = q.get("code"), estado = q.get("state");
  const volver = (r: string) => new Response(null, {
    status: 302,
    headers: { Location: `${appUrl}?retorno=mercadopago&r=${r}`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
  const usuario = estado ? await rpc<string | null>("tomar_intento_mp", { p_estado: estado }) : null;
  if (!usuario) return volver("vencido");
  if (!codigo) return volver("cancelado");
  try {
    await con.canjear(usuario, codigo);
    return volver("ok");
  } catch (e) {
    console.error("Conexión de Mercado Pago:", String(e));
    return volver(e instanceof ErrorNegocio && e.codigo === "cuenta_distinta" ? "cuenta_distinta" : "error");
  }
}
