import type { EstadoSuscripcion } from "../tipos.ts";
import { llamar } from "./supabase.ts";

export async function adherirDebito(email: string) {
  const { url } = await llamar<{ url: string }>("suscripcion", { accion: "crear", email });
  location.assign(url);
}
export const cancelarDebito = () => llamar<{ estado: "cancelada" }>("suscripcion", { accion: "cancelar" });
export const sincronizarDebito = () => llamar<{ estado: EstadoSuscripcion | null }>("suscripcion", { accion: "sincronizar" });
