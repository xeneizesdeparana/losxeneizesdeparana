// Etapa 3 · Checkout Pro con la API de Orders.
import { ErrorMercadoPago } from "../_shared/mercadopago.ts";
import { cancelarOrden } from "../_shared/procesar.ts";
import { type ContextoUsuario, ErrorNegocio } from "../_shared/tipos.ts";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const UUID = /^[0-9a-f-]{36}$/i;
const MINUTOS_ORDEN = 60;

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

  const importe = Number(p.importe).toFixed(2);
  const titulo = `Cuota ${MESES[p.mes - 1]} ${p.anio}`;
  const retorno = `${ctx.appUrl}?retorno=pago&id=${p.pago_id}`;
  try {
    const orden = await ctx.checkout.crearOrden({
      type: "online",
      processing_mode: "manual",
      capture_mode: "automatic_async",
      total_amount: importe,
      external_reference: p.referencia,
      expiration_time: `PT${MINUTOS_ORDEN}M`,
      payer: { email: p.email },
      items: [{ title: titulo, quantity: 1, unit_price: importe }],
      config: {
        online: {
          success_url: retorno,
          failure_url: retorno,
          pending_url: retorno,
          // El regreso automático necesita una dirección pública con HTTPS.
          ...(ctx.appUrl.startsWith("https://") ? { auto_return: "approved" } : {}),
        },
      },
    }, p.pago_id);
    if (!orden.id || !orden.checkout_url) throw new Error("La orden llegó sin checkout_url");
    await ctx.rpc("registrar_orden", {
      p_pago: p.pago_id, p_orden: orden.id, p_url: orden.checkout_url, p_minutos: MINUTOS_ORDEN,
    });
    return { pago_id: p.pago_id, url: orden.checkout_url };
  } catch (e) {
    if (e instanceof ErrorMercadoPago && e.esRechazo) {
      await ctx.rpc("descartar_pago", { p_pago: p.pago_id, p_detalle: e.detalle });
      console.error("Orden rechazada:", e.message);
      throw new ErrorNegocio("mercado_pago_rechazo", 502);
    }
    throw e; // Sin respuesta clara: el próximo intento repite la misma clave de idempotencia.
  }
}
