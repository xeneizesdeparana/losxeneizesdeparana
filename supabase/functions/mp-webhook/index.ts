import { contexto, secreto } from "../_shared/entorno.ts";
import { webhook } from "./manejador.ts";

Deno.serve(async (req) => {
  try {
    return await webhook(contexto(), {
      checkout: secreto("MP_CHECKOUT_WEBHOOK_SECRET"),
      suscripciones: secreto("MP_SUSCRIPCIONES_WEBHOOK_SECRET"),
    }, req);
  } catch (e) {
    console.error(e);
    return new Response(null, { status: 500 });
  }
});
