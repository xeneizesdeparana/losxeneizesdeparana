import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { estadoPago } from "../supabase/functions/estado-pago/manejador.ts";
import { mantenimiento } from "../supabase/functions/mantenimiento/manejador.ts";
import { pagoManual } from "../supabase/functions/pago-manual/manejador.ts";
import { suscripcion } from "../supabase/functions/suscripcion/manejador.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>;
let a: Awaited<ReturnType<typeof e.afiliado>>;
beforeAll(async () => { e = await crearEntorno(); }, 60_000);
beforeEach(async () => { a = await e.afiliado(); e.mp.falla = null; });

const ordenDe = (url: string) => new URL(url).searchParams.get("order_id")!;
const subDe = (url: string) => new URL(url).searchParams.get("preapproval_id")!;
async function pagar() {
  const [c] = await e.cuotas(a.id);
  const r = await pagoManual(a.ctx, { cuota_id: c.id });
  return { cuota: c.id as string, pago: r.pago_id, orden: ordenDe(r.url) };
}
async function adherir() {
  const { url } = await suscripcion(a.ctx, { accion: "crear", email: "pagador@ejemplo.test" }) as { url: string };
  const id = subDe(url);
  e.mp.autorizar(id);
  await e.notificar(a.ctx, "subscription_preapproval", id);
  return id;
}
const cobro = (id: string) => e.notificar(a.ctx, "subscription_authorized_payment", id);
const estados = async () => (await e.cuotas(a.id)).map((c) => c.estado);
const sus = async () => (await e.filas("select * from suscripciones where afiliado_id=$1 order by fecha_alta desc, estado", [a.id]));

describe("pago manual", () => {
  it("crea la orden con el importe de la base y la confirma solo por webhook", async () => {
    const p = await pagar();
    const o = e.mp.ordenes.get(p.orden);
    expect(o).toMatchObject({ type: "online", processing_mode: "manual", total_amount: "5000.00" });
    expect(o.external_reference).toMatch(/^[A-Za-z-]{1,64}$/);
    // Volver de Mercado Pago sin haber pagado no cambia nada.
    expect(await estadoPago(a.ctx, { pago_id: p.pago, status: "approved" })).toMatchObject({ estado: "creado" });
    expect(["pendiente", "vencida"]).toContain((await estados())[0]);
    e.mp.orden(p.orden, "processed", "accredited");
    expect((await e.notificar(a.ctx, "order", p.orden)).status).toBe(200);
    expect(await estados()).toEqual(["pagada"]);
    await expect(pagoManual(a.ctx, { cuota_id: p.cuota })).rejects.toThrow("cuota_pagada");
  });
  it("reutiliza el checkout abierto y maneja pendiente y rechazo", async () => {
    const p = await pagar();
    expect((await pagar()).orden).toBe(p.orden);
    e.mp.orden(p.orden, "processing", "in_process");
    await e.notificar(a.ctx, "order", p.orden);
    expect(await estados()).toEqual(["en_proceso"]);
    await expect(pagar()).rejects.toThrow("pago_en_proceso");
    e.mp.orden(p.orden, "failed", "rejected_by_issuer");
    await e.notificar(a.ctx, "order", p.orden);
    expect((await estados())[0]).not.toBe("en_proceso");
    expect((await pagar()).orden).not.toBe(p.orden);
  });
  it("un rechazo que se puede reintentar deja la cuota impaga y se puede pagar después", async () => {
    const p = await pagar(), antes = await estados();
    e.mp.orden(p.orden, "action_required", "waiting_retry");
    await e.notificar(a.ctx, "order", p.orden);
    expect(await estados()).toEqual(antes);
    expect((await e.pagos(a.id))[0]).toMatchObject({ estado: "creado", estado_detalle: "waiting_retry" });
    expect((await pagar()).orden).toBe(p.orden);
    e.mp.orden(p.orden, "processed", "accredited");
    await e.notificar(a.ctx, "order", p.orden);
    expect(await estados()).toEqual(["pagada"]);
  });
  it("cambia de medio cancelando la orden anterior", async () => {
    const p = await pagar();
    e.mp.orden(p.orden, "action_required", "waiting_payment");
    await e.notificar(a.ctx, "order", p.orden);
    const r = await pagoManual(a.ctx, { cuota_id: p.cuota, reiniciar: true });
    expect(ordenDe(r.url)).not.toBe(p.orden);
    expect(e.mp.ordenes.get(p.orden).status).toBe("canceled");
  });
  it("si Mercado Pago no responde, reintenta sin duplicar la orden", async () => {
    e.mp.falla = { ruta: /POST \/v1\/orders$/, estado: 500 };
    await expect(pagar()).rejects.toThrow();
    await expect(pagar()).rejects.toThrow("operacion_en_curso");
    await e.db.query("update pagos set fecha_creacion = now() - interval '2 minutes' where afiliado_id=$1", [a.id]);
    await pagar();
    expect(await e.pagos(a.id)).toHaveLength(1);
  });
  it("no permite pagar la cuota de otra persona", async () => {
    const otra = await e.afiliado();
    const [c] = await e.cuotas(otra.id);
    await expect(pagoManual(a.ctx, { cuota_id: c.id })).rejects.toThrow("cuota_inexistente");
  });
  it("no acredita un importe distinto", async () => {
    const p = await pagar();
    e.mp.orden(p.orden, "processed", "accredited", { total_amount: "1.00", total_paid_amount: "1.00" });
    await e.notificar(a.ctx, "order", p.orden);
    expect((await estados())[0]).not.toBe("pagada");
    expect(await e.incidencias()).toContainEqual({ tipo: "importe_no_coincide", recurso_id: p.orden });
  });
  it("una devolución deja la cuota impaga", async () => {
    const p = await pagar();
    e.mp.orden(p.orden, "processed", "accredited");
    await e.notificar(a.ctx, "order", p.orden);
    e.mp.orden(p.orden, "refunded", "refunded");
    await e.notificar(a.ctx, "order", p.orden);
    expect((await estados())[0]).not.toBe("pagada");
  });
});

describe("webhooks", () => {
  it("rechaza firmas inválidas o de otro recurso", async () => {
    const p = await pagar();
    e.mp.orden(p.orden, "processed", "accredited");
    expect((await e.notificar(a.ctx, "order", p.orden, { secreto: "otra" })).status).toBe(401);
    // La clave del modo de prueba vale solo si está habilitada.
    expect((await e.notificar(a.ctx, "order", p.orden, { secreto: "de-prueba", otras: ["otra"] })).status).toBe(401);
    expect((await e.notificar(a.ctx, "order", p.orden, { idFirmado: "ORDTST1" })).status).toBe(401);
    expect((await estados())[0]).not.toBe("pagada");
  });
  it("no procesa dos veces el mismo aviso", async () => {
    const p = await pagar();
    e.mp.orden(p.orden, "processed", "accredited");
    await e.notificar(a.ctx, "order", p.orden, { avisoId: "repetido" });
    const antes = e.mp.pedidos.length;
    expect(await (await e.notificar(a.ctx, "order", p.orden, { avisoId: "repetido" })).text()).toBe("ya procesado");
    expect(e.mp.pedidos.length).toBe(antes);
  });
  it("ante una falla responde 500 y el reintento se procesa", async () => {
    const p = await pagar();
    e.mp.orden(p.orden, "processed", "accredited");
    e.mp.falla = { ruta: /GET/, estado: 503 };
    expect((await e.notificar(a.ctx, "order", p.orden, { avisoId: "falla" })).status).toBe(500);
    expect((await e.notificar(a.ctx, "order", p.orden, { avisoId: "falla" })).status).toBe(200);
    expect(await estados()).toEqual(["pagada"]);
  });
  it("un estado viejo que llega tarde no pisa al nuevo", async () => {
    const p = await pagar();
    const vieja = { ...e.mp.ordenes.get(p.orden), status: "processing", status_detail: "in_process" };
    e.mp.orden(p.orden, "processed", "accredited");
    await e.notificar(a.ctx, "order", p.orden);
    e.mp.ordenes.set(p.orden, vieja);
    await e.notificar(a.ctx, "order", p.orden);
    expect(await estados()).toEqual(["pagada"]);
  });
});

describe("suscripción", () => {
  it("se adhiere sin tarjeta en nuestro sistema, cobra y registra la cuota", async () => {
    const id = await adherir();
    const s = e.mp.pedidos.findLast((x) => x.metodo === "POST" && x.ruta === "/preapproval")!.cuerpo;
    expect(s).toMatchObject({ status: "pending", payer_email: "pagador@ejemplo.test", auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: 5000, currency_id: "ARS" } });
    expect(s).not.toHaveProperty("card_token_id");
    expect(s.auto_recurring).not.toHaveProperty("start_date");
    expect((await sus())[0].estado).toBe("activa");
    expect((await cobro(e.mp.cobrar(id, "approved"))).status).toBe(200);
    expect(await estados()).toEqual(["pagada"]);
    await expect(suscripcion(a.ctx, { accion: "crear", email: "x@y.test" })).rejects.toThrow("suscripcion_existente");
  });
  it("procesa el cobro aunque llegue antes que el aviso de la suscripción", async () => {
    const { url } = await suscripcion(a.ctx, { accion: "crear", email: "p@ejemplo.test" }) as { url: string };
    await e.db.query("update suscripciones set identificador_mercado_pago=null where afiliado_id=$1", [a.id]);
    e.mp.autorizar(subDe(url));
    await cobro(e.mp.cobrar(subDe(url), "approved"));
    expect(await estados()).toEqual(["pagada"]);
    expect((await sus())[0].estado).toBe("activa");
  });
  it("si el débito falla se puede pagar a mano, y un reintento posterior cubre el mes siguiente", async () => {
    const id = await adherir();
    const c = await cobro(e.mp.cobrar(id, "rejected", { cobro: "777", estadoCobro: "recycling" })).then(() => "777");
    expect(["pendiente", "vencida"]).toContain((await estados())[0]);
    expect((await e.pagos(a.id))[0]).toMatchObject({ estado: "rechazado", reintentara: true });
    const p = await pagar();
    e.mp.orden(p.orden, "processed", "accredited");
    await e.notificar(a.ctx, "order", p.orden);
    expect(await estados()).toEqual(["pagada"]);
    e.mp.cobrar(id, "approved", { cobro: c });
    await cobro(c);
    expect(await estados()).toEqual(["pagada", "pagada"]);
    const aprobados = (await e.pagos(a.id)).filter((x) => x.estado === "aprobado");
    expect(new Set(aprobados.map((x) => x.cuota_id)).size).toBe(2);
  });
  it("un débito en curso bloquea el pago manual del mismo mes", async () => {
    const id = await adherir();
    await cobro(e.mp.cobrar(id, "in_process"));
    expect(await estados()).toEqual(["en_proceso"]);
    await expect(pagar()).rejects.toThrow("debito_en_curso");
  });
  it("al cobrar, cancela el checkout manual que había quedado abierto", async () => {
    const id = await adherir();
    const p = await pagar();
    await cobro(e.mp.cobrar(id, "approved"));
    expect(e.mp.ordenes.get(p.orden).status).toBe("canceled");
    expect(await estados()).toEqual(["pagada"]);
  });
  it("si el mes ya está pago, el primer débito arranca el mes siguiente", async () => {
    const p = await pagar();
    e.mp.orden(p.orden, "processed", "accredited");
    await e.notificar(a.ctx, "order", p.orden);
    const id = await adherir();
    const inicio = new Date(e.mp.suscripciones.get(id).auto_recurring.start_date);
    expect(inicio.getTime()).toBeGreaterThan(Date.now());
    expect(inicio.toISOString()).toMatch(/-10T15:00:00/);
  });
  it("no se adhiere mientras un pago manual se está acreditando", async () => {
    const p = await pagar();
    e.mp.orden(p.orden, "processing", "in_process"); // el aviso todavía no llegó
    await expect(suscripcion(a.ctx, { accion: "crear", email: "p@ejemplo.test" })).rejects.toThrow("pago_en_proceso");
    expect((await sus()).every((s) => s.estado === "cancelada")).toBe(true);
  });
  it("cancela, conserva el historial y permite volver a adherirse", async () => {
    const id = await adherir();
    await cobro(e.mp.cobrar(id, "approved"));
    expect(await suscripcion(a.ctx, { accion: "cancelar" })).toEqual({ estado: "cancelada" });
    expect(e.mp.suscripciones.get(id).status).toBe("cancelled");
    expect(await e.pagos(a.id)).toHaveLength(1);
    expect(await estados()).toEqual(["pagada"]);
    expect(await adherir()).not.toBe(id);
  });
  it("si Mercado Pago no confirma la baja, la app no la da por hecha", async () => {
    await adherir();
    e.mp.falla = { ruta: /PUT/, estado: 500 };
    await expect(suscripcion(a.ctx, { accion: "cancelar" })).rejects.toThrow();
    expect((await sus())[0].estado).toBe("activa");
  });
  it("reemplaza una adhesión sin terminar en lugar de acumular dos", async () => {
    const r1 = await suscripcion(a.ctx, { accion: "crear", email: "mal@ejemplo.test" }) as { url: string };
    const r2 = await suscripcion(a.ctx, { accion: "crear", email: "bien@ejemplo.test" }) as { url: string };
    expect(e.mp.suscripciones.get(subDe(r1.url)).status).toBe("cancelled");
    expect(e.mp.suscripciones.get(subDe(r2.url)).status).toBe("pending");
  });
  it("registra pausas y contracargos, e ignora el cargo de validación de tarjeta", async () => {
    const id = await adherir();
    const c = e.mp.cobrar(id, "approved");
    await cobro(c);
    const pagoId = String(e.mp.cobros.get(c).payment.id);
    Object.assign(e.mp.pagos.get(pagoId), { status: "charged_back", date_last_updated: e.mp.ahora() });
    await e.notificar(a.ctx, "payment", pagoId);
    expect((await estados())[0]).not.toBe("pagada");
    Object.assign(e.mp.suscripciones.get(id), { status: "paused", last_modified: e.mp.ahora() });
    await e.notificar(a.ctx, "subscription_preapproval", id);
    expect((await sus())[0].estado).toBe("pausada");
    expect((await e.notificar(a.ctx, "payment", "999999")).status).toBe(200);
  });
  it("un cambio de categoría ajusta la misma suscripción y conserva los importes históricos", async () => {
    const id = await adherir();
    await cobro(e.mp.cobrar(id, "approved"));
    const s = e.mp.suscripciones.get(id), prox = new Date();
    prox.setUTCDate(15); prox.setUTCMonth(prox.getUTCMonth() + 1);
    Object.assign(s, { next_payment_date: prox.toISOString(), last_modified: e.mp.ahora() });
    await e.db.query("update afiliados set categoria_id=(select id from categorias where nombre='Categoría 3') where id=$1", [a.id]);
    expect((await mantenimiento(a.ctx)).errores).toBe(0);
    expect(s).toMatchObject({ status: "authorized", auto_recurring: { transaction_amount: 12000 } });
    await cobro(e.mp.cobrar(id, "approved", { fecha: prox.toISOString() }));
    expect((await e.cuotas(a.id)).map((c) => [c.estado, c.importe])).toEqual([["pagada", 5000], ["pagada", 12000]]);
    expect(await sus()).toHaveLength(1);
  });
  it("la tarea diaria recupera un webhook perdido y cancela al dado de baja", async () => {
    const id = await adherir();
    e.mp.cobrar(id, "approved");
    await mantenimiento(a.ctx);
    expect(await estados()).toEqual(["pagada"]);
    await e.db.query("update afiliados set estado='baja' where id=$1", [a.id]);
    await mantenimiento(a.ctx);
    expect(e.mp.suscripciones.get(id).status).toBe("cancelled");
  });
});

describe("seguridad de la base", () => {
  it("cada afiliado ve solo lo suyo y no puede escribir ni llamar funciones internas", async () => {
    await pagar();
    const otra = await e.afiliado();
    for (const t of ["afiliados", "cuotas", "pagos", "suscripciones"]) {
      const col = t === "afiliados" ? "id" : "afiliado_id";
      const f = await e.como(otra.userId, `select ${col} as x from public.${t}`);
      expect(f.every((r) => r.x === otra.id)).toBe(true);
    }
    expect(await e.como(otra.userId, "select 1 from public.cuotas")).toHaveLength(1);
    for (const sql of [
      "update public.cuotas set estado='pagada', fecha_pago=now()",
      "insert into public.pagos(cuota_id,afiliado_id,modalidad,importe,estado) select id,afiliado_id,'manual',importe,'aprobado' from public.cuotas",
      "update public.afiliados set estado='activo'",
      "select * from public.webhook_eventos",
      "select * from public.incidencias",
      "select public.mantenimiento_cuotas()",
      "select public.recalcular_cuota(gen_random_uuid())",
      "select public.alta_afiliado(gen_random_uuid(),'b','c','d',gen_random_uuid(),current_date)",
    ]) await expect(e.como(otra.userId, sql), sql).rejects.toThrow(/permission denied/);
  });
  it("la base impide dos pagos aprobados para una cuota", async () => {
    const [c] = await e.cuotas(a.id);
    const sql = "insert into pagos(cuota_id,afiliado_id,modalidad,importe,estado) values ($1,$2,'manual',1,'aprobado')";
    await e.db.query(sql, [c.id, a.id]);
    await expect(e.db.query(sql, [c.id, a.id])).rejects.toThrow(/pagos_un_aprobado_por_cuota/);
  });
  it("genera las cuotas atrasadas y las marca vencidas", async () => {
    const vieja = await e.afiliado("Categoría 2", "2026-01-15");
    const c = await e.cuotas(vieja.id);
    expect(c.length).toBeGreaterThanOrEqual(12);
    expect(c[0]).toMatchObject({ estado: "vencida", importe: 8000 });
  });
});
