import { llamar } from "./supabase.ts";

export const cambiarCategoria = (categoria_id: string) =>
  llamar<{ debito_ajustado: boolean }>("mi-afiliacion", { accion: "cambiar_categoria", categoria_id });
export const cambiarFoto = (foto: string | null) => llamar("mi-afiliacion", { accion: "cambiar_foto", foto });
