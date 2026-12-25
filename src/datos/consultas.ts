import { hoy } from "../comun/formato.ts";
import { supabase } from "../servicios/supabase.ts";
import type { Afiliado, Cambio, Categoria, Cuota, Pago, Personales, Reglas, Suscripcion } from "../tipos.ts";

export interface FichaCompleta { afiliado: Afiliado; cuotas: Cuota[]; pagos: Pago[]; suscripcion: Suscripcion | null; personales: Personales | null }

/** Trae la ficha por usuario (la propia) o por afiliado (desde el panel). */
export async function leerFicha(columna: "user_id" | "id", valor: string): Promise<FichaCompleta | null> {
  const a = await supabase.from("afiliados").select("*, categorias!categoria_id(*), proxima:categorias!categoria_proxima_id(*)").eq(columna, valor).maybeSingle();
  if (a.error) throw a.error;
  if (!a.data) return null;
  const afiliado = a.data as unknown as Afiliado;
  // Siempre se filtra por afiliado: una persona que administra tiene permiso para ver todas las filas.
  const [c, p, s, d] = await Promise.all([
    supabase.from("cuotas").select("*").eq("afiliado_id", afiliado.id).order("periodo_anio").order("periodo_mes"),
    supabase.from("pagos").select("*").eq("afiliado_id", afiliado.id).order("fecha_creacion", { ascending: false }),
    supabase.from("suscripciones").select("*").eq("afiliado_id", afiliado.id).in("estado", ["pendiente", "activa", "pausada"]).maybeSingle(),
    supabase.from("datos_personales").select("dni, fecha_nacimiento, telefono, domicilio").eq("user_id", afiliado.user_id).maybeSingle(),
  ]);
  const error = c.error ?? p.error ?? s.error ?? d.error;
  if (error) throw error;
  const { iso } = hoy();
  const cuotas = (c.data as Cuota[]).map((q) =>
    q.estado === "pendiente" && q.fecha_vencimiento < iso ? { ...q, estado: "vencida" as const } : q);
  return { afiliado, cuotas, pagos: p.data as Pago[], suscripcion: s.data as Suscripcion | null, personales: d.data as Personales | null };
}

export async function leerReglas() {
  const [r, c] = await Promise.all([
    supabase.from("configuracion").select("*").single(),
    supabase.from("categorias").select("*").order("importe_mensual"),
  ]);
  if (r.error ?? c.error) throw r.error ?? c.error;
  return { reglas: r.data as Reglas, categorias: c.data as Categoria[] };
}

export async function leerCambios(filtro: { afiliado?: string; origen?: string }, cantidad: number) {
  let q = supabase.from("cambios").select("*, afiliados(nombre, apellido, numero_afiliado)").order("id", { ascending: false }).limit(cantidad);
  if (filtro.afiliado) q = q.eq("afiliado_id", filtro.afiliado);
  if (filtro.origen) q = q.eq("origen", filtro.origen);
  const { data, error } = await q;
  if (error) throw error;
  return data as unknown as Cambio[];
}
