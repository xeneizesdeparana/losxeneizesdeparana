// Etapa 5 · Webhook único para las dos modalidades.
// ?app=checkout o ?app=suscripciones indica qué clave secreta usar; la firma
// tiene que coincidir con esa clave, así que cambiar el parámetro no sirve de nada.
import { firmaValida } from "../_shared/firma.ts";
import { ErrorMercadoPago } from "../_shared/mercadopago.ts";
import { sincronizarCobro, sincronizarOrden, sincronizarSuscripcion } from "../_shared/procesar.ts";
import type { Contexto } from "../_shared/tipos.ts";

export type Secretos = Record<"checkout" | "suscripciones", string>;

async function procesar(ctx: Contexto, app: string, tipo: string, id: string): Promise<string> {
  if (app === "checkout") return tipo === "order" || tipo === "orders" ? sincronizarOrden(ctx, id) : "ignorado";
  switch (tipo) {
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

export async function webhook(ctx: Contexto, secretos: Secretos, req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const q = new URL(req.url).searchParams;
  const app = q.get("app");
  if (app !== "checkout" && app !== "suscripciones") return new Response(null, { status: 400 });

  const dataId = q.get("data.id");
  const valida = await firmaValida({
    firma: req.headers.get("x-signature"), requestId: req.headers.get("x-request-id"), dataId, secreto: secretos[app],
  });
  if (!valida || !dataId) return new Response(null, { status: 401 });

  // Del cuerpo solo se usa el identificador del aviso y su tipo; nunca importes ni estados.
  const cuerpo = await req.json().catch(() => ({})) as Record<string, unknown>;
  const tipo = String(q.get("type") ?? cuerpo.type ?? "desconocido");
  const aviso = [app, tipo, dataId, cuerpo.action, cuerpo.id ?? cuerpo.date_created ?? ""].join(":");

  const evento = await ctx.rpc<{ id: string; procesado: boolean }>("registrar_evento", {
    p_identificador: aviso, p_tipo: tipo, p_recurso: dataId,
  });
  if (evento.procesado) return new Response("ya procesado");

  // Se procesa antes de responder: si algo falla, el 500 hace que Mercado Pago reintente.
  try {
    const resultado = await procesar(ctx, app, tipo, dataId);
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
