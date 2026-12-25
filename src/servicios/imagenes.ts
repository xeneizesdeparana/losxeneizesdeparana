import { ErrorApp } from "../comun/errores.ts";
import { supabase } from "./supabase.ts";

const publicas = () => supabase.storage.from("publicas");
const PROVISORIA = /^provisoria-\d$/;

/** Logos y fotos de difusión: son públicos, así que el enlace es fijo. */
export const urlImagen = (ruta: string) => PROVISORIA.test(ruta) ? `${import.meta.env.BASE_URL}carrusel/${ruta}.svg` : publicas().getPublicUrl(ruta).data.publicUrl;

/**
 * Sube las imágenes nuevas, guarda con las rutas de todas y recién ahí borra las que
 * dejaron de usarse. Si algo falla, no quedan archivos sueltos ni se pierde lo anterior.
 */
export async function guardarConImagenes(carpeta: "beneficios" | "carrusel", imagenes: (string | Blob | null)[], anteriores: (string | null)[], guardar: (rutas: (string | null)[]) => Promise<unknown>) {
  const subidas: string[] = [], rutas: (string | null)[] = [];
  try {
    for (const i of imagenes) {
      if (!(i instanceof Blob)) { rutas.push(i); continue; }
      const ruta = `${carpeta}/${crypto.randomUUID()}.webp`;
      const { error } = await publicas().upload(ruta, i, { contentType: "image/webp", cacheControl: "31536000" });
      if (error) throw new ErrorApp("foto_no_subida");
      subidas.push(ruta); rutas.push(ruta);
    }
    await guardar(rutas);
  } catch (e) { if (subidas.length > 0) await publicas().remove(subidas); throw e; }
  const sobran = anteriores.filter((x): x is string => x !== null && !PROVISORIA.test(x) && !rutas.includes(x));
  if (sobran.length > 0) await publicas().remove(sobran);
}
