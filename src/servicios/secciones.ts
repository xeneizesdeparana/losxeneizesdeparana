import { ErrorApp } from "../comun/errores.ts";
import type { AjustesNoticias, ConteoSorteo, DatosSorteo, Noticia, Sorteo, SorteoAutomatico } from "../tipos.ts";
import { llamar, supabase } from "./supabase.ts";

const accion = <T = { ok: true }>(nombre: string, d: object) => llamar<T>("administracion", { accion: nombre, ...d });

// ------------------------------------------------------------------ Sorteos
/** Sin "todos", solo los publicados: quien administra tiene permiso para ver los demás. */
export async function leerSorteos(todos = false) {
  let q = supabase.from("sorteos").select("*, sorteo_ganadores(*)").order("orden", { referencedTable: "sorteo_ganadores" });
  q = todos ? q.order("fecha_creacion", { ascending: false }) : q.eq("estado", "publicado").order("fecha_publicacion", { ascending: false });
  const { data, error } = await q.limit(60);
  if (error) throw error;
  return data as unknown as Sorteo[];
}
export async function leerSorteoAutomatico() {
  const { data, error } = await supabase.from("sorteo_automatico").select("*").single();
  if (error) throw error;
  return data as SorteoAutomatico;
}
export async function contarParticipantes() {
  const { data, error } = await supabase.rpc("participantes_sorteo");
  if (error) throw new ErrorApp(error.message);
  return data as ConteoSorteo;
}
export const guardarSorteo = (sorteo_id: string | null, datos: DatosSorteo) => accion<{ id: string }>("guardar_sorteo", { sorteo_id, datos });
export const sortear = (sorteo_id: string, repetir: boolean) => accion("sortear", { sorteo_id, repetir });
export const publicarSorteo = (sorteo_id: string, publicar: boolean) => accion("publicar_sorteo", { sorteo_id, publicar });
export const quitarSorteo = (sorteo_id: string) => accion("quitar_sorteo", { sorteo_id });
export const guardarSorteoAutomatico = (datos: Omit<SorteoAutomatico, "proximo">) => accion("sorteo_automatico", { datos });

// ----------------------------------------------------------------- Noticias
export async function leerNoticias(todas = false) {
  let q = supabase.from("noticias").select("*");
  q = todas ? q.order("fecha_creacion", { ascending: false }) : q.eq("publicada", true).order("fecha_publicacion", { ascending: false });
  const [n, a] = await Promise.all([q.limit(60), supabase.from("configuracion").select("noticias_boton, noticias_enlace").single()]);
  if (n.error ?? a.error) throw n.error ?? a.error;
  return { noticias: n.data as Noticia[], ajustes: a.data as AjustesNoticias };
}
/** null si no existe, se quitó o el enlace está mal copiado. */
export async function leerNoticia(id: string) {
  const [n, a] = await Promise.all([supabase.from("noticias").select("*").eq("id", id).eq("publicada", true).maybeSingle(),
    supabase.from("configuracion").select("noticias_boton, noticias_enlace").single()]);
  if ((n.error && n.error.code !== "22P02") || a.error) throw n.error ?? a.error;
  return { noticia: n.data as Noticia | null, ajustes: a.data as AjustesNoticias };
}
export const guardarNoticia = (noticia_id: string | null, datos: Pick<Noticia, "titulo" | "texto" | "instagram" | "publicada" | "donar">) => accion<{ id: string }>("guardar_noticia", { noticia_id, datos });
export const quitarNoticia = (noticia_id: string) => accion("quitar_noticia", { noticia_id });
export const guardarBotonNoticias = (boton: string, enlace: string) => accion("boton_noticias", { boton, enlace });
