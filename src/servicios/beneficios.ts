import type { Beneficio, FotoCarrusel } from "../tipos.ts";
import { llamar, supabase } from "./supabase.ts";

/** Sin "todos", los publicados. La base ya deja ver solo los de la categoría propia. */
export async function leerBeneficios(todos = false, categoria?: string) {
  let q = supabase.from("beneficios").select("*").order("fecha_creacion");
  if (!todos) q = q.eq("publicado", true);
  const { data, error } = await q;
  if (error) throw error;
  // Quien administra puede leerlos todos: en su propia sección ve solo los suyos.
  return (data as Beneficio[]).filter((b) => !categoria || !b.categorias || b.categorias.includes(categoria));
}
export const guardarBeneficio = (beneficio_id: string | null, datos: Omit<Beneficio, "id">) => llamar<{ id: string }>("administracion", { accion: "guardar_beneficio", beneficio_id, datos });
export const quitarBeneficio = (beneficio_id: string) => llamar("administracion", { accion: "quitar_beneficio", beneficio_id });

export async function leerCarrusel() {
  const { data, error } = await supabase.from("configuracion").select("carrusel").single();
  if (error) throw error;
  return data.carrusel as FotoCarrusel[];
}
export const guardarCarrusel = (fotos: FotoCarrusel[]) => llamar("administracion", { accion: "carrusel", fotos });
