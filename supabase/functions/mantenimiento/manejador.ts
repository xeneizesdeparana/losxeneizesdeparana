// Tarea diaria: genera cuotas, marca vencidas y repara lo que un webhook perdido
// haya dejado sin actualizar. También lleva a Mercado Pago los cambios de categoría.
import { ajustarSuscripcion, sincronizarCobrosDe, sincronizarOrden, sincronizarSuscripcion } from "../_shared/procesar.ts";
import type { Contexto } from "../_shared/tipos.ts";

export async function mantenimiento(ctx: Contexto) {
  const cuotas = await ctx.rpc<Record<string, number>>("mantenimiento_cuotas");
  const p = await ctx.rpc<{ ordenes: string[]; suscripciones: string[] }>("pendientes_de_conciliar");
  let errores = 0;
  const enTandas = async (ids: string[], tarea: (id: string) => Promise<unknown>) => {
    for (let i = 0; i < ids.length; i += 5) {
      const r = await Promise.allSettled(ids.slice(i, i + 5).map(tarea));
      for (const x of r) if (x.status === "rejected") { errores++; console.error("Conciliación:", String(x.reason)); }
    }
  };
  await enTandas(p.ordenes, (id) => sincronizarOrden(ctx, id));
  await enTandas(p.suscripciones, async (id) => {
    await sincronizarSuscripcion(ctx, id);
    await sincronizarCobrosDe(ctx, id);
    await ajustarSuscripcion(ctx, id);
  });
  return { ...cuotas, ordenes: p.ordenes.length, suscripciones: p.suscripciones.length, errores };
}
