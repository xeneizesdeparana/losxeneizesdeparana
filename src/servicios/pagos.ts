import type { ResumenPago } from "../tipos.ts";
import { llamar } from "./supabase.ts";

/** Pide el checkout al backend y lleva a la persona a Mercado Pago. */
export async function pagarCuota(cuotaId: string, reiniciar = false) {
  const { url } = await llamar<{ url: string }>("pago-manual", { cuota_id: cuotaId, reiniciar });
  location.assign(url);
}
export const consultarPago = (pagoId: string) => llamar<ResumenPago>("estado-pago", { pago_id: pagoId });
