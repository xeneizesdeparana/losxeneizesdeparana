import { clavesWebhook, contexto } from "../_shared/entorno.ts";
import { webhook } from "./manejador.ts";

Deno.serve(async (req) => {
  try {
    return await webhook(contexto(), clavesWebhook(), req);
  } catch (e) {
    console.error(e);
    return new Response(null, { status: 500 });
  }
});
