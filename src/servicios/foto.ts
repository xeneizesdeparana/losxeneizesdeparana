import { ErrorApp } from "../comun/errores.ts";
import { supabase } from "./supabase.ts";

const fotos = () => supabase.storage.from("fotos");

/** Las fotos son privadas: se ven con un enlace que vence en una hora. */
export async function enlaceFoto(ruta: string) {
  const { data } = await fotos().createSignedUrl(ruta, 3600);
  return data?.signedUrl ?? "";
}

/** Sube la foto con nombre nuevo, la asigna con "guardar" y recién ahí borra la anterior. */
export async function reemplazarFoto(userId: string, imagen: Blob | null, anterior: string | null, guardar: (ruta: string | null) => Promise<unknown>) {
  const ruta = imagen && `${userId}/${crypto.randomUUID()}.webp`;
  if (imagen && ruta) {
    const { error } = await fotos().upload(ruta, imagen, { contentType: "image/webp" });
    if (error) throw new ErrorApp("foto_no_subida");
  }
  try { await guardar(ruta); } catch (e) { if (ruta) await fotos().remove([ruta]); throw e; }
  if (anterior) await fotos().remove([anterior]);
}
