import { createClient } from "@supabase/supabase-js";
import { config } from "../comun/config.ts";
import { ErrorApp } from "../comun/errores.ts";

export const supabase = createClient(config.url ?? "http://sin-configurar.invalid", config.clave ?? "sin-configurar", {
  // PKCE devuelve el código en la consulta (?code=) y no choca con las rutas #/ de la app.
  auth: { flowType: "pkce" },
});

export async function llamar<T>(funcion: string, cuerpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(funcion, { body: cuerpo });
  if (!error) return data as T;
  const respuesta = (error as { context?: unknown }).context;
  const detalle = respuesta instanceof Response ? await respuesta.json().catch(() => null) : null;
  throw new ErrorApp(detalle?.error ?? "");
}
