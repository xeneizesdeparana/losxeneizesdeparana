import { ErrorApp } from "../comun/errores.ts";
import type { Donacion, EstadoPago, ResumenDonacion } from "../tipos.ts";
import { llamar, supabase } from "./supabase.ts";

export interface EstadoDonacion { donacion_id: string; estado: EstadoPago; detalle: string | null; importe: number; noticia: string }

/** Falso mientras no haya una cuenta de Mercado Pago conectada. Ante la duda, no se ofrece. */
export async function sePuedeDonar() {
  const { data } = await supabase.rpc("se_puede_donar");
  return data === true;
}
/** Pide el checkout al backend y lleva a la persona a Mercado Pago. */
export async function donar(noticia_id: string, importe: number) {
  const { url } = await llamar<{ url: string }>("donar", { accion: "crear", noticia_id, importe });
  location.assign(url);
}
export const consultarDonacion = (donacion_id: string) => llamar<EstadoDonacion>("donar", { accion: "estado", donacion_id });

export async function leerDonaciones() {
  const [d, r] = await Promise.all([
    // Los intentos que no llegaron a pagarse no se muestran.
    supabase.from("donaciones").select("*").not("estado", "in", "(creado,rechazado,cancelado)").order("fecha_creacion", { ascending: false }).limit(200),
    supabase.rpc("resumen_donaciones"),
  ]);
  if (d.error ?? r.error) throw new ErrorApp((d.error ?? r.error)!.message);
  return { donaciones: d.data as Donacion[], resumen: r.data as ResumenDonacion[] };
}
