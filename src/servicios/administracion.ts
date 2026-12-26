import { ErrorApp } from "../comun/errores.ts";
import type { Permiso } from "../comun/permisos.ts";
import type { Afiliado, Categoria, Reglas, Seguimiento } from "../tipos.ts";
import { llamar, supabase } from "./supabase.ts";

export async function leerSeguimiento(anio: number) {
  const { data, error } = await supabase.rpc("seguimiento", { p_anio: anio });
  if (error) throw new ErrorApp(error.message);
  return data as Seguimiento[];
}
/** Del último al primer año con cuotas emitidas; el actual está siempre. */
export async function leerAnios(actual: number) {
  const punta = (ascending: boolean) => supabase.from("cuotas").select("periodo_anio").order("periodo_anio", { ascending }).limit(1);
  const r = await Promise.all([punta(true), punta(false)]);
  for (const { error } of r) if (error) throw new ErrorApp(error.message);
  const puntas = [actual, ...r.flatMap(({ data }) => (data ?? []).map((c) => Number(c.periodo_anio)))];
  const desde = Math.min(...puntas), hasta = Math.max(...puntas);
  return Array.from({ length: hasta - desde + 1 }, (_, i) => hasta - i);
}
export const aprobarSolicitud = (d: { user_id: string; nombre: string; apellido: string; categoria_id: string; fecha_alta: string }) =>
  llamar<{ afiliado_id: string; numero_afiliado: number }>("administracion", { accion: "aprobar", ...d });
export const rechazarSolicitud = (user_id: string) => llamar("administracion", { accion: "rechazar", user_id });
type Editable = Partial<Pick<Afiliado, "nombre" | "apellido" | "email" | "numero_afiliado" | "fecha_alta" | "categoria_id" | "estado" | "dia_vencimiento" | "foto">>;
export const actualizarAfiliado = (afiliado_id: string, d: Editable) =>
  llamar<{ debito_ajustado: boolean }>("administracion", { accion: "actualizar", afiliado_id, ...d });

export const guardarReglas = (datos: Reglas) => llamar("administracion", { accion: "reglas", datos });
export const guardarCategoria = (categoria_id: string | null, datos: Omit<Categoria, "id">, impagas: boolean) =>
  llamar<{ id: string }>("administracion", { accion: "categoria", categoria_id, datos, impagas });
export const editarCuota = (d: { cuota_id: string; importe: number; fecha_vencimiento: string; anulada: boolean }) =>
  llamar("administracion", { accion: "editar_cuota", ...d });
export const agregarCuota = (d: { afiliado_id: string; anio: number; mes: number }) => llamar("administracion", { accion: "agregar_cuota", ...d });
export const registrarPago = (d: { cuota_id: string; medio: string; fecha: string }) => llamar("administracion", { accion: "registrar_pago", ...d });
export const deshacerPago = (pago_id: string) => llamar("administracion", { accion: "deshacer_pago", pago_id });
export const nombrarAdministrador = (email: string, permisos: Permiso[]) => llamar("administracion", { accion: "nombrar_administrador", email, permisos });
export const guardarPermisos = (user_id: string, permisos: Permiso[]) => llamar("administracion", { accion: "guardar_permisos", user_id, permisos });
export const quitarCategoria = (categoria_id: string) => llamar("administracion", { accion: "quitar_categoria", categoria_id });
export const quitarFicha = (afiliado_id: string) => llamar("administracion", { accion: "quitar_ficha", afiliado_id });
export const quitarAdministrador = (user_id: string) => llamar("administracion", { accion: "quitar_administrador", user_id });
