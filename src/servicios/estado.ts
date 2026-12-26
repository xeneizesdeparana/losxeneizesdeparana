import { ErrorApp } from "../comun/errores.ts";
import { llamar, supabase } from "./supabase.ts";

export interface Anuncio { id: string; titulo: string; texto: string; cada_horas: number | null }
export interface Redes { titulo: string; facebook: string | null; tiktok: string | null; instagram: string | null }
export interface EstadoApp { mantenimiento: { titulo: string; texto: string } | null; aviso: Anuncio | null; redes?: Redes }
export interface AjustesEstado {
  mantenimiento: boolean; mantenimiento_titulo: string; mantenimiento_texto: string;
  aviso_activo: boolean; aviso_titulo: string; aviso_texto: string; aviso_desde: string | null; aviso_hasta: string | null;
  /** null = una sola vez, 0 = cada vez que entran, n = cada n horas */
  aviso_cada_horas: number | null;
}

export async function leerEstadoApp() {
  const { data, error } = await supabase.rpc("ver_estado_app");
  if (error) throw new ErrorApp(error.message);
  return data as EstadoApp;
}
/** La base solo se los entrega a la administración general. */
export async function leerAjustesEstado() {
  const { data, error } = await supabase.from("estado_app").select("*").single();
  if (error) throw new ErrorApp(error.message);
  return data as AjustesEstado;
}
export async function esGeneral(userId: string) {
  const { data, error } = await supabase.from("administradores").select("general").eq("user_id", userId).maybeSingle();
  if (error) throw new ErrorApp(error.message);
  return Boolean(data?.general);
}
export const guardarMantenimiento = (d: { activo: boolean; titulo: string; texto: string }) => llamar("administracion", { accion: "mantenimiento", ...d });
export const guardarRedes = (d: { [k in keyof Redes]: string }) => llamar("administracion", { accion: "redes", ...d });
export const guardarAviso = (d: { activo: boolean; titulo: string; texto: string; desde: string; hasta: string; cada_horas: number | null }) => llamar("administracion", { accion: "aviso", ...d });
