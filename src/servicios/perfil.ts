import { ErrorApp } from "../comun/errores.ts";
import type { Personales } from "../tipos.ts";
import { llamar, supabase } from "./supabase.ts";

export type DatosPerfil = Partial<Record<keyof Personales | "email", string>>;
export const guardarMisDatos = (datos: DatosPerfil) => llamar("mi-afiliacion", { accion: "datos", datos });
export const guardarPersonales = (afiliado_id: string, datos: DatosPerfil) => llamar("administracion", { accion: "datos_personales", afiliado_id, datos });

/** Pide la contraseña actual para que no alcance con encontrar la app abierta. */
export async function cambiarClave(correo: string, actual: string, nueva: string) {
  const a = await supabase.auth.signInWithPassword({ email: correo, password: actual });
  if (a.error) throw new ErrorApp(a.error.code === "invalid_credentials" ? "clave_actual" : "");
  const { error } = await supabase.auth.updateUser({ password: nueva });
  if (error) throw new ErrorApp(error.code === "same_password" ? "clave_igual" : error.code === "weak_password" ? "clave_debil" : "");
}
