const e = import.meta.env;
// Al desarrollar se usa el proyecto de pruebas. Ambos valores son públicos. En el
// sitio publicado este bloque no existe: ahí mandan las variables del repositorio.
const pruebas = import.meta.env.DEV
  ? { url: "https://cgssfdzqynrzmdmmsxbd.supabase.co", clave: "sb_publishable_KVEnBPgOvakpfqRlxCP07w_R0V-JG7k" }
  : { url: undefined, clave: undefined };
export const config = {
  url: (e.VITE_SUPABASE_URL as string | undefined) || pruebas.url,
  clave: (e.VITE_SUPABASE_CLAVE_PUBLICA as string | undefined) || pruebas.clave,
  pena: (e.VITE_NOMBRE_PENA as string | undefined) || "Los Xeneizes de Paraná",
};
export const configurada = Boolean(config.url && config.clave);
/** Dirección pública de la app, con barra final. */
export const urlApp = new URL(e.BASE_URL, location.origin).href;
