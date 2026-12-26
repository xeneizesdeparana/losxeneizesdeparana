// Entorno de pruebas: PostgreSQL real (PGlite) con las migraciones del proyecto
// y un doble de la API de Mercado Pago. El doble existe solo para probar; la
// aplicación publicada habla siempre con api.mercadopago.com.
import { PGlite } from "@electric-sql/pglite";
import { createHmac, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { MercadoPago } from "../supabase/functions/_shared/mercadopago.ts";
import { type ContextoUsuario, ErrorNegocio, type Rpc } from "../supabase/functions/_shared/tipos.ts";
import { webhook } from "../supabase/functions/mp-webhook/manejador.ts";

const FIRMA = "clave-webhook";

export async function crearEntorno() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; grant usage on schema auth, public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text,
      email_confirmed_at timestamptz, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant execute on function auth.uid() to anon, authenticated;
    create schema storage; grant usage on schema storage to authenticated, service_role;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant all on storage.objects to authenticated, service_role;
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/')) - 1] $$;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  const dir = "supabase/migrations/";
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(dir + f, "utf8"));
  await db.exec(readFileSync("supabase/datos_prueba.sql", "utf8"));
  await db.exec("update categorias set cobro_activo = true");

  const rpc: Rpc = async <T>(funcion: string, p: Record<string, unknown> = {}) => {
    const claves = Object.keys(p);
    try {
      const r = await db.query<{ r: T }>(
        `select public.${funcion}(${claves.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, Object.values(p));
      return r.rows[0].r;
    } catch (e: any) {
      if (e.code === "P0001") throw new ErrorNegocio(e.message);
      throw e;
    }
  };

  const mp = new MercadoPagoDoble();
  const conexion = { exigir: async () => {}, comprobar: async () => true };
  const cliente = new MercadoPago("token-de-prueba", mp.fetch);

  async function afiliado(categoria = "Categoría 1", alta?: string) {
    const email = `${randomUUID()}@ejemplo.test`;
    const u = await db.query<{ id: string }>("insert into auth.users(email) values ($1) returning id", [email]);
    const c = await db.query<{ id: string }>("select id from categorias where nombre = $1", [categoria]);
    const id = await rpc<string>("alta_afiliado", {
      p_user: u.rows[0].id, p_nombre: "Ana", p_apellido: "Prueba", p_email: email, p_categoria: c.rows[0].id,
      p_fecha_alta: alta ?? (await db.query<{ h: string }>("select hoy_argentina()::text as h")).rows[0].h,
    });
    const ctx: ContextoUsuario = { rpc, conexion, checkout: cliente, suscripciones: cliente, appUrl: "https://pena.test/app/", usuarioId: u.rows[0].id };
    return { id, userId: u.rows[0].id, email, ctx };
  }

  /** Una persona que se registra desde la app, con su correo confirmado o no. */
  async function registrar(nombre = "Beto", confirmado = true, datos: Record<string, unknown> = {}) {
    const u = await db.query<{ id: string }>(
      "insert into auth.users(email, email_confirmed_at, raw_user_meta_data) values ($1, $2, $3) returning id",
      [`${randomUUID()}@ejemplo.test`, confirmado ? new Date() : null, { nombre, apellido: "Nuevo", numero_afiliado: 1, categoria: "Categoría 3", ...datos }]);
    const ctx: ContextoUsuario = { rpc, conexion, checkout: cliente, suscripciones: cliente, appUrl: "https://pena.test/app/", usuarioId: u.rows[0].id };
    return { userId: u.rows[0].id, ctx };
  }

  let aviso = 0;
  async function notificar(ctx: ContextoUsuario, tipo: string, id: string,
    o: { avisoId?: string; secreto?: string; idFirmado?: string; otras?: string[] } = {}) {
    const ts = String(Date.now()), requestId = randomUUID();
    const v1 = createHmac("sha256", o.secreto ?? FIRMA)
      .update(`id:${(o.idFirmado ?? id).toLowerCase()};request-id:${requestId};ts:${ts};`).digest("hex");
    return webhook(ctx, [FIRMA, "", ...(o.otras ?? [])], new Request(`https://x.test/mp-webhook?data.id=${id}&type=${tipo}`, {
      method: "POST",
      headers: { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": requestId },
      body: JSON.stringify({ id: o.avisoId ?? `aviso-${++aviso}`, type: tipo, action: "x", data: { id } }),
    }));
  }

  const filas = async <T = any>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
  const cuotas = (af: string) => filas(
    "select id, estado, importe::float as importe, periodo_anio * 12 + periodo_mes as n from cuotas where afiliado_id = $1 order by n", [af]);
  const pagos = (af: string) => filas("select * from pagos where afiliado_id = $1 order by fecha_creacion", [af]);
  const incidencias = () => filas("select tipo, recurso_id from incidencias");
  const como = async <T = any>(userId: string, sql: string) =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
      await tx.exec("set local role authenticated");
      return (await tx.query<T>(sql)).rows;
    });
  return { db, rpc, mp, afiliado, registrar, notificar, filas, cuotas, pagos, incidencias, como };
}

/** Reproduce los contratos documentados de Orders, Preapproval y Authorized Payments. */
export class MercadoPagoDoble {
  ordenes = new Map<string, any>();
  suscripciones = new Map<string, any>();
  cobros = new Map<string, any>();
  pagos = new Map<string, any>();
  pedidos: { metodo: string; ruta: string; cuerpo: any }[] = [];
  /** Hace fallar el próximo pedido que coincida. */
  falla: { ruta: RegExp; estado: number } | null = null;
  private idem = new Map<string, any>();
  private n = 1000;
  private reloj = Date.now();
  ahora() { return new Date(this.reloj += 1000).toISOString(); }

  fetch: typeof fetch = async (url, init) => {
    const u = new URL(String(url)), metodo = init?.method ?? "GET", ruta = u.pathname;
    const cuerpo = init?.body ? JSON.parse(String(init.body)) : undefined;
    this.pedidos.push({ metodo, ruta, cuerpo });
    const ok = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s });
    if (this.falla?.ruta.test(`${metodo} ${ruta}`)) {
      const s = this.falla.estado;
      this.falla = null;
      return ok({ message: "falla provocada" }, s);
    }
    let m: RegExpMatchArray | null;
    if (metodo === "POST" && ruta === "/v1/orders") {
      const clave = new Headers(init!.headers).get("x-idempotency-key")!;
      if (!this.idem.has(clave)) {
        const id = `ORDTST${++this.n}`;
        const o = { ...cuerpo, id, status: "created", status_detail: "created", total_paid_amount: "0.00", currency: "ARS",
          checkout_url: `https://mp.test/checkout?order_id=${id}`, last_updated_date: this.ahora() };
        this.ordenes.set(id, o);
        this.idem.set(clave, o);
      }
      return ok(this.idem.get(clave), 201);
    }
    if ((m = ruta.match(/^\/v1\/orders\/([^/]+)(\/cancel)?$/))) {
      const o = this.ordenes.get(m[1]);
      if (!o) return ok({ errors: [{ code: "order_not_found" }] }, 404);
      if (m[2]) {
        if (!["created", "action_required"].includes(o.status)) return ok({ errors: [{ code: "cannot_cancel_order" }] }, 409);
        Object.assign(o, { status: "canceled", status_detail: "canceled_transaction", last_updated_date: this.ahora() });
      }
      return ok(o);
    }
    if (metodo === "POST" && ruta === "/preapproval") {
      const id = `pre${++this.n}`;
      const s = { ...cuerpo, id, last_modified: this.ahora(), next_payment_date: cuerpo.auto_recurring.start_date ?? new Date().toISOString(),
        init_point: `https://mp.test/subs?preapproval_id=${id}` };
      this.suscripciones.set(id, s);
      return ok(s, 201);
    }
    if ((m = ruta.match(/^\/preapproval\/([^/]+)$/))) {
      const s = this.suscripciones.get(m[1]);
      if (!s) return ok({ message: "not found" }, 404);
      if (metodo === "PUT") {
        if (s.status === "cancelled") return ok({ message: "You can not modify a cancelled preapproval." }, 400);
        if (cuerpo.auto_recurring) Object.assign(s.auto_recurring, cuerpo.auto_recurring);
        if (cuerpo.status) s.status = cuerpo.status;
        s.last_modified = this.ahora();
      }
      return ok(s);
    }
    if (ruta === "/authorized_payments/search") {
      return ok({ results: [...this.cobros.values()].filter((c) =>
        (!u.searchParams.get("preapproval_id") || c.preapproval_id === u.searchParams.get("preapproval_id")) &&
        (!u.searchParams.get("payment_id") || String(c.payment?.id) === u.searchParams.get("payment_id"))) });
    }
    if ((m = ruta.match(/^\/authorized_payments\/(.+)$/))) {
      const c = this.cobros.get(m[1]);
      return c ? ok(c) : ok({}, 404);
    }
    if ((m = ruta.match(/^\/v1\/payments\/(.+)$/))) {
      const p = this.pagos.get(m[1]);
      return p ? ok(p) : ok({}, 404);
    }
    return ok({}, 404);
  };

  // ---- Lo que haría una persona en Mercado Pago
  orden(id: string, status: string, status_detail: string, cambios: object = {}) {
    const o = this.ordenes.get(id);
    Object.assign(o, { status, status_detail, last_updated_date: this.ahora() },
      status === "processed" ? { total_paid_amount: o.total_amount, transactions: { payments: [{ id: `PAY${id}`, status }] } } : {}, cambios);
  }
  autorizar(id: string) { Object.assign(this.suscripciones.get(id), { status: "authorized", last_modified: this.ahora() }); }
  cobrar(suscripcion: string, estado: string, o: { cobro?: string; fecha?: string; estadoCobro?: string; importe?: number } = {}) {
    const s = this.suscripciones.get(suscripcion);
    const id = o.cobro ?? String(++this.n), pagoId = ++this.n;
    this.pagos.set(String(pagoId), { id: pagoId, status: estado, status_detail: estado === "approved" ? "accredited" : "cc_rejected_insufficient_amount",
      transaction_amount: o.importe ?? s.auto_recurring.transaction_amount, currency_id: "ARS", date_last_updated: this.ahora() });
    this.cobros.set(id, { id: Number(id), preapproval_id: suscripcion, status: o.estadoCobro ?? "processed",
      debit_date: this.cobros.get(id)?.debit_date ?? o.fecha ?? new Date().toISOString(), last_modified: this.ahora(),
      retry_attempt: 1, payment: { id: pagoId, status: estado } });
    return id;
  }
}
