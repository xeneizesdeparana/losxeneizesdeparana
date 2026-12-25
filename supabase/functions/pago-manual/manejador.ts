// Etapa 3 · Checkout Pro con la API de Orders.
import { abrirCheckout, cancelarOrden } from "../_shared/procesar.ts";
import { type ContextoUsuario, ErrorNegocio } from "../_shared/tipos.ts";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const UUID = /^[0-9a-f-]{36}$/i;

type Preparado =
  | { accion: "crear"; pago_id: string; referencia: string; importe: number; email: string; mes: number; anio: number }
  | { accion: "reutilizar"; pago_id: string; url: string }
  | { accion: "cancelar_orden"; orden_id: string };

/** El navegador solo manda qué cuota quiere pagar. Importe, titular y período salen de la base. */
export async function pagoManual(ctx: ContextoUsuario, cuerpo: Record<string, unknown>) {
  const cuota = String(cuerpo.cuota_id ?? "");
  if (!UUID.test(cuota)) throw new ErrorNegocio("cuota_inexistente", 400);

  await ctx.conexion.exigir();

  const preparar = (reiniciar: boolean) =>
    ctx.rpc<Preparado>("preparar_pago_manual", { p_user: ctx.usuarioId, p_cuota: cuota, p_reiniciar: reiniciar });

  let p = await preparar(cuerpo.reiniciar === true);
  if (p.accion === "cancelar_orden") {
    await cancelarOrden(ctx, p.orden_id);
    p = await preparar(false);
  }
  if (p.accion === "cancelar_orden") throw new ErrorNegocio("operacion_en_curso");
  if (p.accion === "reutilizar") return { pago_id: p.pago_id, url: p.url };

  const p_pago = p.pago_id;
  const url = await abrirCheckout(ctx, {
    clave: p_pago, referencia: p.referencia, importe: p.importe, email: p.email, titulo: `Cuota ${MESES[p.mes - 1]} ${p.anio}`,
    retorno: `${ctx.appUrl}?retorno=pago&id=${p_pago}`, rechazo: "mercado_pago_rechazo",
    registrar: (p_orden, p_url, p_minutos) => ctx.rpc("registrar_orden", { p_pago, p_orden, p_url, p_minutos }),
    descartar: (p_detalle) => ctx.rpc("descartar_pago", { p_pago, p_detalle }),
  });
  return { pago_id: p_pago, url };
}
