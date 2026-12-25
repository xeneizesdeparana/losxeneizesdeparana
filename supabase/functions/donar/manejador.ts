// Donación desde una noticia. El importe lo elige la persona; si se pagó o no, lo dice
// solo Mercado Pago, igual que con las cuotas.
import { abrirCheckout, sincronizarOrden } from "../_shared/procesar.ts";
import { type ContextoUsuario, ErrorNegocio } from "../_shared/tipos.ts";
import { importe, uuid } from "../_shared/validar.ts";

type Preparada =
  | { accion: "crear"; donacion_id: string; referencia: string; importe: number; email: string }
  | { accion: "reutilizar"; donacion_id: string; url: string };

async function crear(ctx: ContextoUsuario, c: Record<string, unknown>) {
  const p_noticia = uuid(c.noticia_id), p_importe = importe(c.importe);
  await ctx.conexion.exigir();
  const d = await ctx.rpc<Preparada>("preparar_donacion", { p_user: ctx.usuarioId, p_noticia, p_importe });
  if (d.accion === "reutilizar") return { donacion_id: d.donacion_id, url: d.url };
  const url = await abrirCheckout(ctx, {
    clave: d.donacion_id, referencia: d.referencia, importe: d.importe, email: d.email, titulo: "Donación a la peña",
    retorno: `${ctx.appUrl}?retorno=donacion&id=${d.donacion_id}`, rechazo: "donacion_rechazada",
    registrar: (p_orden, p_url, p_minutos) => ctx.rpc("registrar_orden_donacion", { p_donacion: d.donacion_id, p_orden, p_url, p_minutos }),
    descartar: (p_detalle) => ctx.rpc("descartar_donacion", { p_donacion: d.donacion_id, p_detalle }),
  });
  return { donacion_id: d.donacion_id, url };
}

async function estado(ctx: ContextoUsuario, c: Record<string, unknown>) {
  const p_donacion = uuid(c.donacion_id);
  const leer = () => ctx.rpc<{ orden_id: string | null; estado: string } | null>("donacion_de_usuario", { p_user: ctx.usuarioId, p_donacion });
  const d = await leer();
  if (!d) throw new ErrorNegocio("pago_inexistente", 404);
  if (!d.orden_id || !["creado", "en_proceso"].includes(d.estado)) return d;
  await sincronizarOrden(ctx, d.orden_id);
  return leer();
}

export async function donar(ctx: ContextoUsuario, c: Record<string, unknown>): Promise<unknown> {
  if (c.accion === "crear") return crear(ctx, c);
  if (c.accion === "estado") return estado(ctx, c);
  throw new ErrorNegocio("accion_invalida", 400);
}
