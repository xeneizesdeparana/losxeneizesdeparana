// Etapa 4 · Suscripción sin plan asociado y con pago pendiente: el afiliado
// elige el medio de pago en Mercado Pago y nosotros nunca vemos la tarjeta.
import { ErrorMercadoPago } from "../_shared/mercadopago.ts";
import { ajustarSuscripcion, cancelarOrden, cancelarSuscripcion, sincronizarCobrosDe, sincronizarSuscripcion } from "../_shared/procesar.ts";
import { type ContextoUsuario, ErrorNegocio } from "../_shared/tipos.ts";

type Preparada =
  | { accion: "cancelar"; mp_id: string }
  | {
    accion: "crear"; suscripcion_id: string; referencia: string; importe: number; email: string;
    inicio: string | null; motivo: string; ordenes_a_cancelar: string[];
  };
type Vigente = { id: string; mp_id: string | null; estado: string } | null;

export async function suscripcion(ctx: ContextoUsuario, cuerpo: Record<string, unknown>) {
  switch (cuerpo.accion) {
    case "crear": return crear(ctx, String(cuerpo.email ?? "").trim());
    case "cancelar": return cancelar(ctx);
    case "sincronizar": return sincronizar(ctx);
    default: throw new ErrorNegocio("accion_invalida", 400);
  }
}

async function crear(ctx: ContextoUsuario, email: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 128) throw new ErrorNegocio("email_invalido", 400);
  await ctx.conexion.exigir();
  const preparar = () => ctx.rpc<Preparada>("preparar_suscripcion", { p_user: ctx.usuarioId, p_email: email });

  let s = await preparar();
  if (s.accion === "cancelar") {
    await cancelarSuscripcion(ctx, s.mp_id);
    s = await preparar();
  }
  if (s.accion === "cancelar") throw new ErrorNegocio("operacion_en_curso");

  try {
    for (const orden of s.ordenes_a_cancelar) {
      // Si justo se está pagando a mano, el débito cobraría el mismo mes: se espera.
      if (["en_proceso", "aprobado"].includes(await cancelarOrden(ctx, orden))) {
        await ctx.rpc("descartar_suscripcion", { p_suscripcion: s.suscripcion_id });
        throw new ErrorNegocio("pago_en_proceso");
      }
    }
    const creada = await ctx.suscripciones.crearSuscripcion({
      reason: s.motivo,
      external_reference: s.referencia,
      payer_email: s.email,
      back_url: `${ctx.appUrl}?retorno=suscripcion`,
      status: "pending",
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: Number(s.importe),
        currency_id: "ARS",
        ...(s.inicio ? { start_date: new Date(s.inicio).toISOString() } : {}),
      },
    });
    if (!creada.id || !creada.init_point) throw new Error("La suscripción llegó sin init_point");
    await ctx.rpc("registrar_suscripcion", { p_suscripcion: s.suscripcion_id, p_mp_id: creada.id, p_url: creada.init_point });
    return { url: creada.init_point };
  } catch (e) {
    if (e instanceof ErrorMercadoPago && e.esRechazo) {
      await ctx.rpc("descartar_suscripcion", { p_suscripcion: s.suscripcion_id });
      console.error("Suscripción rechazada:", e.message);
      throw new ErrorNegocio("mercado_pago_rechazo", 502);
    }
    throw e;
  }
}

async function cancelar(ctx: ContextoUsuario) {
  const v = await ctx.rpc<Vigente>("suscripcion_vigente", { p_user: ctx.usuarioId });
  if (!v) throw new ErrorNegocio("sin_suscripcion", 404);
  if (!v.mp_id) {
    await ctx.rpc("descartar_suscripcion", { p_suscripcion: v.id });
    return { estado: "cancelada" };
  }
  const estado = await cancelarSuscripcion(ctx, v.mp_id);
  // Solo se informa la baja si Mercado Pago la confirmó.
  if (estado !== "cancelada") throw new ErrorNegocio("no_se_pudo_cancelar", 502);
  return { estado };
}

async function sincronizar(ctx: ContextoUsuario) {
  const v = await ctx.rpc<Vigente>("suscripcion_vigente", { p_user: ctx.usuarioId });
  if (!v?.mp_id) return { estado: v?.estado ?? null };
  const estado = await sincronizarSuscripcion(ctx, v.mp_id);
  if (estado === "activa") {
    await sincronizarCobrosDe(ctx, v.mp_id);
    await ajustarSuscripcion(ctx, v.mp_id);
  }
  return { estado };
}
