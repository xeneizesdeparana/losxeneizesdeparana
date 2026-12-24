import { contexto, secreto } from "../_shared/entorno.ts";
import { mantenimiento } from "./manejador.ts";

const huella = async (t: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));

Deno.serve(async (req) => {
  // Se comparan huellas completas para no filtrar información por tiempo.
  const [a, b] = await Promise.all([huella(req.headers.get("x-cron-secret") ?? ""), huella(secreto("CRON_SECRET"))]);
  if (a.reduce((dif, x, i) => dif | (x ^ b[i]), 0) !== 0) return new Response(null, { status: 401 });
  try {
    return Response.json(await mantenimiento(contexto()));
  } catch (e) {
    console.error(e);
    return new Response(null, { status: 500 });
  }
});
