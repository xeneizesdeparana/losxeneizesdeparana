// Sincronización con Mercado Pago. El webhook, el regreso del checkout y la
// tarea diaria pasan todos por acá: siempre se consulta el estado real en la API
// y recién después se actualiza la base.
import { type Cobro, ErrorMercadoPago, type MercadoPago } from "./mercadopago.ts";
import { type Contexto, ErrorNegocio } from "./tipos.ts";

const numero = (v: unknown) => (v === undefined || v === null || v === "" ? null : Number(v));
const masReciente = (...fechas: (string | undefined)[]) =>
  fechas.filter((f): f is string => !!f).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

const MINUTOS_ORDEN = 60;

/** Crea la orden de Checkout Pro y devuelve la dirección para pagar. La usan cuotas y donaciones. */
export async function abrirCheckout(ctx: Contexto, o: {
  /** Clave de idempotencia: el id del registro que ya está en la base. */
  clave: string; referencia: string; importe: number; email: string; titulo: string; retorno: string; rechazo: string;
  registrar: (orden: string, url: string, minutos: number) => Promise<unknown>; descartar: (detalle: string) => Promise<unknown>;
}): Promise<string> {
  const importe = Number(o.importe).toFixed(2);
  try {
    const orden = await ctx.checkout.crearOrden({
      type: "online",
      processing_mode: "manual",
      capture_mode: "automatic_async",
      total_amount: importe,
      external_reference: o.referencia,
      expiration_time: `PT${MINUTOS_ORDEN}M`,
      payer: { email: o.email },
      items: [{ title: o.titulo, quantity: 1, unit_price: importe }],
      config: {
        online: {
          success_url: o.retorno,
          failure_url: o.retorno,
          pending_url: o.retorno,
          // El regreso automático necesita una dirección pública con HTTPS.
          ...(ctx.appUrl.startsWith("https://") ? { auto_return: "approved" } : {}),
        },
      },
    }, o.clave);
    if (!orden.id || !orden.checkout_url) throw new Error("La orden llegó sin checkout_url");
    await o.registrar(orden.id, orden.checkout_url, MINUTOS_ORDEN);
    return orden.checkout_url;
  } catch (e) {
    if (e instanceof ErrorMercadoPago && e.esRechazo) {
      await o.descartar(e.detalle);
      console.error("Orden rechazada:", e.message);
      throw new ErrorNegocio(o.rechazo, 502);
    }
    throw e; // Sin respuesta clara: el próximo intento repite la misma clave de idempotencia.
  }
}

export async function sincronizarOrden(ctx: Contexto, id: string): Promise<string> {
  const o = await ctx.checkout.obtenerOrden(id);
  const pagos = o.transactions?.payments ?? [];
  const pago = pagos.find((p) => p.status === "processed") ?? pagos.at(-1);
  // La referencia la pone la base al crear el registro y dice de qué se trata.
  return ctx.rpc<string>(o.external_reference?.startsWith("donacion-") ? "aplicar_donacion" : "aplicar_orden", {
    p_orden: o.id,
    p_referencia: o.external_reference ?? null,
    p_estado: o.status,
    p_detalle: o.status_detail ?? null,
    p_total: numero(o.total_amount),
    p_pagado: numero(o.total_paid_amount),
    p_moneda: o.currency ?? null,
    p_pago_id: pago?.reference_id ?? pago?.id ?? null,
    p_actualizado: o.last_updated_date ?? null,
  });
}

/** Cancela una orden abierta y deja en la base el estado que haya quedado. */
export async function cancelarOrden(ctx: Contexto, id: string): Promise<string> {
  try {
    await ctx.checkout.cancelarOrden(id);
  } catch (e) {
    // Ya cancelada, vencida o en proceso de pago: decide la consulta que sigue.
    if (!(e instanceof ErrorMercadoPago) || (e.estado !== 409 && !e.esRechazo)) throw e;
  }
  return sincronizarOrden(ctx, id);
}

export async function sincronizarSuscripcion(ctx: Contexto, id: string): Promise<string> {
  const aplicar = async () => {
    const s = await ctx.suscripciones.obtenerSuscripcion(id);
    return ctx.rpc<string>("aplicar_suscripcion", {
      p_mp_id: s.id,
      p_referencia: s.external_reference === undefined ? null : String(s.external_reference),
      p_estado: s.status,
      p_importe: numero(s.auto_recurring?.transaction_amount),
      p_moneda: s.auto_recurring?.currency_id ?? null,
      p_proximo: s.next_payment_date ?? null,
      p_medio: s.payment_method_id ?? null,
      p_actualizado: s.last_modified ?? null,
    });
  };
  const resultado = await aplicar();
  if (resultado !== "huerfana") return resultado;
  // Dada de baja acá pero viva en Mercado Pago: se cancela para que no cobre.
  await ctx.suscripciones.modificarSuscripcion(id, { status: "cancelled" });
  return aplicar();
}

export async function cancelarSuscripcion(ctx: Contexto, id: string): Promise<string> {
  try {
    await ctx.suscripciones.modificarSuscripcion(id, { status: "cancelled" });
  } catch (e) {
    if (!(e instanceof ErrorMercadoPago) || !e.esRechazo) throw e;
  }
  return sincronizarSuscripcion(ctx, id);
}

export async function sincronizarCobro(ctx: Contexto, dato: string | Cobro): Promise<string> {
  const c = typeof dato === "string" ? await ctx.suscripciones.obtenerCobro(dato) : dato;
  // El cobro no informa cuánto se pagó de verdad: se lee del pago asociado.
  const pago = c.payment?.id ? await ctx.suscripciones.obtenerPago(String(c.payment.id)) : null;

  const aplicar = () =>
    ctx.rpc<{ resultado: string; ordenes_a_cancelar?: string[] }>("aplicar_cobro", {
      p_cobro: String(c.id),
      p_mp_suscripcion: c.preapproval_id,
      p_estado_cobro: c.status,
      p_pago_id: pago ? String(pago.id) : null,
      p_pago_estado: pago?.status ?? null,
      p_detalle: pago?.status_detail ?? null,
      p_importe: numero(pago?.transaction_amount),
      p_moneda: pago?.currency_id ?? null,
      p_fecha_debito: c.debit_date ?? c.date_created,
      p_intento: c.retry_attempt ?? null,
      p_actualizado: masReciente(c.last_modified, pago?.date_last_updated),
    });

  let r = await aplicar();
  if (r.resultado === "ajeno") {
    // El aviso del cobro puede llegar antes que el de la suscripción.
    if ((await sincronizarSuscripcion(ctx, c.preapproval_id)) !== "ajena") r = await aplicar();
  }
  for (const orden of r.ordenes_a_cancelar ?? []) {
    try {
      await cancelarOrden(ctx, orden);
    } catch (e) {
      // El cobro ya quedó registrado; la tarea diaria vuelve a mirar la orden.
      console.error("No se pudo cancelar la orden", orden, String(e));
    }
  }
  return r.resultado;
}

export async function sincronizarCobrosDe(ctx: Contexto, suscripcion: string) {
  for (const c of await ctx.suscripciones.buscarCobros({ preapproval_id: suscripcion })) await sincronizarCobro(ctx, c);
}

/** Baja del afiliado, cambio de categoría o de precio. Conserva la misma suscripción. */
export async function ajustarSuscripcion(ctx: Contexto, id: string): Promise<string> {
  const a = await ctx.rpc<{ accion: string; importe?: number }>("ajuste_de_suscripcion", { p_mp_id: id });
  if (a.accion === "cancelar") return cancelarSuscripcion(ctx, id);
  if (a.accion === "cambiar_importe") {
    await ctx.suscripciones.modificarSuscripcion(id, { auto_recurring: { transaction_amount: Number(a.importe) } });
    return sincronizarSuscripcion(ctx, id);
  }
  return "sin_cambios";
}

/** Lleva un cambio de la ficha al débito, si hay. Si falla, lo reintenta la tarea diaria. */
export async function intentarAjuste(ctx: Contexto, debito: string | null) {
  try {
    if (debito) await ajustarSuscripcion(ctx, debito);
    return { debito_ajustado: true };
  } catch (e) {
    console.error(e);
    return { debito_ajustado: false };
  }
}

export type { MercadoPago };
