import { conexion, contexto } from "../_shared/entorno.ts";
import { retornoMp } from "./manejador.ts";

Deno.serve(async (req) => {
  try {
    const ctx = contexto();
    return await retornoMp(ctx.rpc, conexion(), ctx.appUrl, req);
  } catch (e) {
    console.error(e);
    return new Response(null, { status: 500 });
  }
});
