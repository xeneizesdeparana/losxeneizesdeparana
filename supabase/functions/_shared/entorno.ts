// Lo único que toca Deno, los secretos y supabase-js. El resto se puede probar aparte.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { MercadoPago } from "./mercadopago.ts";
import { type Contexto, type ContextoUsuario, ErrorNegocio, type Rpc } from "./tipos.ts";

export function secreto(nombre: string): string {
  const v = Deno.env.get(nombre);
  if (!v) throw new Error(`Falta el secreto ${nombre}`);
  return v;
}

/** Los proyectos nuevos reciben SUPABASE_SECRET_KEYS; los anteriores, la clave service_role. */
function claveBackend(): string {
  const nuevas = Deno.env.get("SUPABASE_SECRET_KEYS");
  return (nuevas && JSON.parse(nuevas).default) || secreto("SUPABASE_SERVICE_ROLE_KEY");
}

const supabase = createClient(secreto("SUPABASE_URL"), claveBackend(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const rpc: Rpc = async <T>(funcion: string, parametros?: Record<string, unknown>) => {
  const { data, error } = await supabase.rpc(funcion, parametros);
  if (error) {
    if (error.code === "P0001") throw new ErrorNegocio(error.message);
    throw new Error(`${funcion}: ${error.message}`);
  }
  return data as T;
};

export function contexto(): Contexto {
  return {
    rpc,
    checkout: new MercadoPago(() => secreto("MP_CHECKOUT_ACCESS_TOKEN")),
    suscripciones: new MercadoPago(() => secreto("MP_SUSCRIPCIONES_ACCESS_TOKEN")),
    appUrl: secreto("APP_URL").replace(/\/*$/, "/"),
  };
}

function cors(req: Request): Record<string, string> {
  const permitidos = [secreto("APP_URL"), ...(Deno.env.get("ORIGENES_EXTRA") ?? "").split(",")]
    .map((o) => o.trim()).filter(Boolean).map((o) => new URL(o).origin);
  const origen = req.headers.get("origin") ?? "";
  return {
    ...(permitidos.includes(origen) ? { "Access-Control-Allow-Origin": origen } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

/** Publica un manejador que exige una sesión válida. */
export function servirUsuario(manejador: (ctx: ContextoUsuario, cuerpo: Record<string, unknown>) => Promise<unknown>) {
  Deno.serve(async (req) => {
    const encabezados = { ...cors(req), "Content-Type": "application/json", "Cache-Control": "no-store" };
    const responder = (estado: number, datos: unknown) =>
      new Response(JSON.stringify(datos), { status: estado, headers: encabezados });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: encabezados });
    if (req.method !== "POST") return responder(405, { error: "metodo_no_permitido" });
    try {
      const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user) return responder(401, { error: "sesion_vencida" });
      const cuerpo = await req.json().catch(() => ({}));
      return responder(200, await manejador({ ...contexto(), usuarioId: data.user.id }, cuerpo ?? {}));
    } catch (e) {
      if (e instanceof ErrorNegocio) return responder(e.estado, { error: e.codigo });
      console.error(e);
      return responder(502, { error: "error_inesperado" });
    }
  });
}
