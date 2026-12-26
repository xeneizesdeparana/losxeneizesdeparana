// Webhook único de la aplicación, para pagos sueltos, débitos y la propia conexión.
import { firmaValida } from "../_shared/firma.ts";
import { ErrorMercadoPago } from "../_shared/mercadopago.ts";
import { sincronizarCobro, sincronizarOrden, sincronizarSuscripcion } from "../_shared/procesar.ts";
import type { Contexto } from "../_shared/tipos.ts";

async function procesar(ctx: Contexto, tipo: string, id: string): Promise<string> {
  switch (tipo) {
    case "order": case "orders": return sincronizarOrden(ctx, id);
    case "mp-connect": return `conexion_${await ctx.conexion.comprobar()}`;
    case "subscription_preapproval": return sincronizarSuscripcion(ctx, id);
    case "subscription_authorized_payment": return sincronizarCobro(ctx, id);
    case "payment": {
      // Cubre devoluciones y contracargos. El cargo mínimo con el que Mercado Pago
      // valida la tarjeta no tiene cobro asociado y se descarta acá.
      const cobro = await ctx.rpc<string | null>("cobro_por_pago", { p_pago_id: id })
        ?? (await ctx.suscripciones.buscarCobros({ payment_id: id }))[0]?.id;
      return cobro ? sincronizarCobro(ctx, String(cobro)) : "sin_cobro_asociado";
    }
    default: return "ignorado";
  }
}

export async function webhook(ctx: Contexto, secretos: string[], req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const q = new URL(req.url).searchParams;
  const dataId = q.get("data.id");
  const valida = (await Promise.all(secretos.map((secreto) => firmaValida({
    firma: req.headers.get("x-signature"), requestId: req.headers.get("x-request-id"), dataId, secreto,
  })))).includes(true);
  if (!valida || !dataId) return new Response(null, { status: 401 });

  // Del cuerpo solo se usa el identificador del aviso y su tipo; nunca importes ni estados.
  const cuerpo = await req.json().catch(() => ({})) as Record<string, unknown>;
  const tipo = String(q.get("type") ?? cuerpo.type ?? "desconocido");
  const aviso = [tipo, dataId, cuerpo.action, cuerpo.id ?? cuerpo.date_created ?? ""].join(":");

  const evento = await ctx.rpc<{ id: string; procesado: boolean }>("registrar_evento", {
    p_identificador: aviso, p_tipo: tipo, p_recurso: dataId,
  });
  if (evento.procesado) return new Response("ya procesado");

  // Se procesa antes de responder: si algo falla, el 500 hace que Mercado Pago reintente.
  try {
    const resultado = await procesar(ctx, tipo, dataId);
    await ctx.rpc("cerrar_evento", { p_evento: evento.id, p_resultado: resultado });
    return new Response("ok");
  } catch (e) {
    if (e instanceof ErrorMercadoPago && e.estado === 404) {
      await ctx.rpc("cerrar_evento", { p_evento: evento.id, p_resultado: "recurso_inexistente" });
      return new Response("ok");
    }
    console.error("Webhook", tipo, dataId, String(e));
    await ctx.rpc("cerrar_evento", { p_evento: evento.id, p_resultado: "error", p_error: String(e) });
    return new Response(null, { status: 500 });
  }
}
