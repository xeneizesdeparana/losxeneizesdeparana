import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { miAfiliacion } from "../supabase/functions/mi-afiliacion/manejador.ts";
import { pagoManual } from "../supabase/functions/pago-manual/manejador.ts";
import { suscripcion } from "../supabase/functions/suscripcion/manejador.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>;
let admin: Awaited<ReturnType<typeof e.registrar>>;
let cat: Record<string, string>;
const REGLAS = { dia_vencimiento: 10, dias_primera_cuota: 10, alta_cobra_hasta_dia: null, cambio_permitido: true, cambio_desde: 1, cambio_hasta: 31, cambio_rige: "mes_siguiente" };
const hacer = (accion: string, d: object = {}, quien = admin.ctx) => administracion(quien, { accion, ...d }) as Promise<any>;
const reglas = (d: object = {}) => hacer("reglas", { datos: { ...REGLAS, ...d } });
const cambiar = (a: any, categoria: string) => miAfiliacion(a.ctx, { accion: "cambiar_categoria", categoria_id: cat[categoria] });
const ficha = async (id: string) => (await e.filas("select * , fecha_alta::text as alta, cuotas_desde::text as desde, categoria_proxima_desde::text as proxima from afiliados where id=$1", [id]))[0];
/** Cambia el "hoy" de la base. */
const hoyEs = (f: string) => e.db.exec(`create or replace function public.hoy_argentina() returns date language sql stable as $$ select date '${f}' $$`);

beforeAll(async () => {
  e = await crearEntorno();
  admin = await e.registrar("Admin");
  await e.rpc("hacer_administrador", { p_email: (await e.filas("select email from auth.users where id=$1", [admin.userId]))[0].email });
  cat = Object.fromEntries((await e.filas("select nombre, id from categorias")).map((c) => [c.nombre, c.id]));
}, 60_000);
beforeEach(async () => { await hoyEs("2026-12-24"); await reglas(); });

describe("primera cuota y vencimientos", () => {
  it("quien se suma después del vencimiento no nace con una cuota vencida", async () => {
    const a = await e.afiliado("Categoría 1", "2026-12-24");
    const [c] = await e.filas("select estado, fecha_vencimiento::text as v from cuotas where afiliado_id=$1", [a.id]);
    expect(c).toEqual({ estado: "pendiente", v: "2027-01-03" });
  });
  it("puede empezar a pagar el mes siguiente si la regla lo dice", async () => {
    await reglas({ alta_cobra_hasta_dia: 15 });
    const tarde = await e.afiliado("Categoría 1", "2026-12-24"), temprano = await e.afiliado("Categoría 1", "2026-12-15");
    expect(await e.cuotas(tarde.id)).toHaveLength(0);
    expect(await e.cuotas(temprano.id)).toHaveLength(1);
    await e.rpc("mantenimiento_cuotas");
    expect(await e.cuotas(tarde.id)).toHaveLength(0);
    const { url } = await suscripcion(tarde.ctx, { accion: "crear", email: "p@ejemplo.test" }) as { url: string };
    expect(e.mp.suscripciones.get(new URL(url).searchParams.get("preapproval_id")!).auto_recurring.start_date).toBe("2027-01-10T15:00:00.000Z");
    await hoyEs("2027-01-02");
    await e.rpc("mantenimiento_cuotas");
    expect(await e.cuotas(tarde.id)).toHaveLength(1);
  });
  it("respeta el día de vencimiento de cada persona", async () => {
    await hoyEs("2026-12-05");
    const a = await e.afiliado("Categoría 1", "2026-11-01");
    await hacer("actualizar", { afiliado_id: a.id, dia_vencimiento: 20 });
    const v = () => e.filas("select fecha_vencimiento::text as v from cuotas where afiliado_id=$1 order by periodo_anio, periodo_mes", [a.id]).then((f) => f.map((x) => x.v));
    expect(await v()).toEqual(["2026-11-11", "2026-12-20"]);
    await hoyEs("2027-01-01");
    await e.rpc("mantenimiento_cuotas");
    expect((await v())[2]).toBe("2027-01-20");
    await hacer("actualizar", { afiliado_id: a.id, dia_vencimiento: null });
    expect((await v())[2]).toBe("2027-01-10");
  });
});

describe("cambio de categoría por el afiliado", () => {
  it("solo dentro del rango de días y rige desde el mes siguiente", async () => {
    await reglas({ cambio_desde: 1, cambio_hasta: 10 });
    const a = await e.afiliado("Categoría 1", "2026-12-01");
    await expect(cambiar(a, "Categoría 3")).rejects.toThrow("cambio_fuera_de_fecha");
    await hoyEs("2026-12-10");
    await cambiar(a, "Categoría 3");
    expect(await ficha(a.id)).toMatchObject({ categoria_id: cat["Categoría 1"], categoria_proxima_id: cat["Categoría 3"], proxima: "2027-01-01" });
    await hoyEs("2027-01-01");
    await e.rpc("mantenimiento_cuotas");
    expect(await ficha(a.id)).toMatchObject({ categoria_id: cat["Categoría 3"], categoria_proxima_id: null });
    expect((await e.cuotas(a.id)).map((c) => c.importe)).toEqual([5000, 12000]);
  });
  it("se puede dejar sin efecto antes de que rija, aun fuera del rango", async () => {
    const a = await e.afiliado("Categoría 1");
    await cambiar(a, "Categoría 2");
    await reglas({ cambio_desde: 1, cambio_hasta: 2 });
    await cambiar(a, "Categoría 1");
    expect((await ficha(a.id)).categoria_proxima_id).toBeNull();
    await expect(cambiar(a, "Categoría 1")).rejects.toThrow("categoria_igual");
  });
  it("puede regir al momento o estar deshabilitado", async () => {
    const a = await e.afiliado("Categoría 1");
    await reglas({ cambio_rige: "inmediato" });
    await cambiar(a, "Categoría 2");
    expect((await ficha(a.id)).categoria_id).toBe(cat["Categoría 2"]);
    await reglas({ cambio_permitido: false });
    await expect(cambiar(a, "Categoría 1")).rejects.toThrow("cambio_no_permitido");
  });
  it("no se puede con la afiliación suspendida ni a una categoría inactiva", async () => {
    const a = await e.afiliado("Categoría 1");
    const id = (await hacer("categoria", { datos: { nombre: "Vieja", importe_mensual: 100, beneficios: [], activa: false, cobro_activo: true } })).id;
    await expect(miAfiliacion(a.ctx, { accion: "cambiar_categoria", categoria_id: id })).rejects.toThrow("categoria_invalida");
    await hacer("actualizar", { afiliado_id: a.id, estado: "suspendido" });
    await expect(cambiar(a, "Categoría 2")).rejects.toThrow("afiliacion_inactiva");
  });
  it("ajusta el débito al importe de la categoría programada", async () => {
    const a = await e.afiliado("Categoría 1");
    const [c] = await e.cuotas(a.id);
    await hacer("registrar_pago", { cuota_id: c.id, medio: "efectivo", fecha: "2026-12-24" });
    const { url } = await suscripcion(a.ctx, { accion: "crear", email: "p@ejemplo.test" }) as { url: string };
    const id = new URL(url).searchParams.get("preapproval_id")!;
    e.mp.autorizar(id);
    await e.notificar(a.ctx, "suscripciones", "subscription_preapproval", id);
    expect(await cambiar(a, "Categoría 3")).toEqual({ debito_ajustado: true });
    expect(e.mp.suscripciones.get(id).auto_recurring.transaction_amount).toBe(12000);
  });
});

describe("edición desde el panel", () => {
  it("crea y edita categorías; las cuotas impagas cambian solo si se pide", async () => {
    const datos = { nombre: "Cadete", descripcion: "Menores", importe_mensual: 3000, beneficios: ["Uno", " "], activa: true, cobro_activo: true };
    const { id } = await hacer("categoria", { datos });
    const a = await e.afiliado("Cadete");
    await hacer("categoria", { categoria_id: id, datos: { ...datos, nombre: "Juvenil", importe_mensual: 3500 } });
    expect((await e.cuotas(a.id))[0].importe).toBe(3000);
    await hacer("categoria", { categoria_id: id, impagas: true, datos: { ...datos, nombre: "Juvenil", importe_mensual: 4000 } });
    expect((await e.cuotas(a.id))[0].importe).toBe(4000);
    expect((await e.filas("select nombre, beneficios from categorias where id=$1", [id]))[0]).toEqual({ nombre: "Juvenil", beneficios: ["Uno"] });
    await expect(hacer("categoria", { datos: { ...datos, nombre: "Juvenil" } })).rejects.toThrow("categoria_repetida");
    await expect(hacer("categoria", { datos: { ...datos, importe_mensual: 0 } })).rejects.toThrow("importe_invalido");
  });
  it("corrige el número, y el automático saltea los ocupados", async () => {
    const a = await e.afiliado(), b = await e.afiliado();
    const n = (await ficha(b.id)).numero_afiliado;
    await expect(hacer("actualizar", { afiliado_id: a.id, numero_afiliado: n })).rejects.toThrow("numero_ocupado");
    await hacer("actualizar", { afiliado_id: a.id, numero_afiliado: n + 1, nombre: "Anita", fecha_alta: "2026-01-15" });
    expect(await ficha(a.id)).toMatchObject({ numero_afiliado: n + 1, nombre: "Anita", apellido: "Prueba", alta: "2026-01-15" });
    expect((await ficha((await e.afiliado()).id)).numero_afiliado).toBe(n + 2);
  });
  it("anula una cuota sin que la tarea diaria la vuelva a emitir", async () => {
    const a = await e.afiliado("Categoría 1", "2026-12-01");
    const [c] = await e.cuotas(a.id);
    const d = { cuota_id: c.id, importe: 4500, fecha_vencimiento: "2026-12-10" };
    await hacer("editar_cuota", { ...d, anulada: true });
    await e.rpc("mantenimiento_cuotas");
    expect((await e.cuotas(a.id)).map((x) => x.estado)).toEqual(["anulada"]);
    await expect(pagoManual(a.ctx, { cuota_id: c.id })).rejects.toThrow("cuota_anulada");
    await expect(hacer("registrar_pago", { cuota_id: c.id, medio: "efectivo", fecha: "2026-12-24" })).rejects.toThrow("cuota_anulada");
    await hacer("editar_cuota", { ...d, anulada: false, fecha_vencimiento: "2026-12-30" });
    expect((await e.cuotas(a.id))[0]).toMatchObject({ estado: "pendiente", importe: 4500 });
  });
  it("si cambia el importe, cancela el checkout abierto y el siguiente usa el nuevo", async () => {
    const a = await e.afiliado("Categoría 1");
    const [c] = await e.cuotas(a.id);
    await pagoManual(a.ctx, { cuota_id: c.id });
    const vieja = [...e.mp.ordenes.values()].at(-1);
    await hacer("editar_cuota", { cuota_id: c.id, importe: 6000, fecha_vencimiento: "2027-01-05", anulada: false });
    expect(vieja.status).toBe("canceled");
    await pagoManual(a.ctx, { cuota_id: c.id });
    expect(Number([...e.mp.ordenes.values()].at(-1).total_amount)).toBe(6000);
  });
  it("registra un pago en mano y lo puede deshacer", async () => {
    const a = await e.afiliado("Categoría 1");
    const [c] = await e.cuotas(a.id);
    await expect(hacer("registrar_pago", { cuota_id: c.id, medio: "efectivo", fecha: "2026-12-25" })).rejects.toThrow("fecha_pago_invalida");
    await hacer("registrar_pago", { cuota_id: c.id, medio: "transferencia", fecha: "2026-12-20" });
    expect((await e.cuotas(a.id))[0].estado).toBe("pagada");
    await expect(hacer("editar_cuota", { cuota_id: c.id, importe: 1, fecha_vencimiento: "2026-12-10" })).rejects.toThrow("cuota_pagada");
    const [p] = await e.pagos(a.id);
    await hacer("deshacer_pago", { pago_id: p.id });
    expect((await e.cuotas(a.id))[0].estado).toBe("pendiente");
    await expect(hacer("deshacer_pago", { pago_id: p.id })).rejects.toThrow("pago_no_editable");
  });
  it("agrega cuotas de otros meses sin duplicar", async () => {
    const a = await e.afiliado("Categoría 1");
    await hacer("agregar_cuota", { afiliado_id: a.id, anio: 2026, mes: 11 });
    expect((await e.cuotas(a.id)).map((c) => c.estado)).toEqual(["vencida", "pendiente"]);
    await expect(hacer("agregar_cuota", { afiliado_id: a.id, anio: 2026, mes: 11 })).rejects.toThrow("cuota_existente");
  });
  it("rechaza reglas y datos inválidos", async () => {
    await expect(reglas({ cambio_desde: 20, cambio_hasta: 5 })).rejects.toThrow("reglas_invalidas");
    await expect(reglas({ dia_vencimiento: 31 })).rejects.toThrow("numero_invalido");
    await expect(reglas({ cambio_rige: "x" })).rejects.toThrow("reglas_invalidas");
    const a = await e.afiliado();
    await expect(hacer("actualizar", { afiliado_id: a.id, estado: "x" })).rejects.toThrow("estado_invalido");
    await expect(hacer("actualizar", { afiliado_id: a.id, fecha_alta: "2026-02-30" })).rejects.toThrow("fecha_invalida");
  });
});

describe("historial y permisos", () => {
  it("anota quién cambió qué, con el antes y el después", async () => {
    const a = await e.afiliado("Categoría 1");
    await cambiar(a, "Categoría 2");
    await hacer("actualizar", { afiliado_id: a.id, dia_vencimiento: 15 });
    const h = await e.filas("select origen, actor, tema, antes, despues from cambios where afiliado_id=$1 and tema='afiliados' order by id", [a.id]);
    expect(h).toEqual([
      expect.objectContaining({ origen: "afiliado", antes: { categoria_proxima_id: null }, despues: { categoria_proxima_id: cat["Categoría 2"] } }),
      expect.objectContaining({ origen: "administracion", actor: "Admin Nuevo", antes: { dia_vencimiento: null }, despues: { dia_vencimiento: 15 } }),
    ]);
    expect((await e.como(admin.userId, "select 1 from cambios")).length).toBeGreaterThan(2);
    expect(await e.como(a.userId, "select 1 from cambios")).toHaveLength(0);
  });
  it("un afiliado no puede usar ninguna acción del panel ni escribir directo", async () => {
    const a = await e.afiliado();
    const [c] = await e.cuotas(a.id);
    for (const [accion, d] of Object.entries({
      reglas: { datos: REGLAS }, categoria: { datos: { nombre: "X", importe_mensual: 1, beneficios: [], activa: true, cobro_activo: true } },
      actualizar: { afiliado_id: a.id, nombre: "X" }, editar_cuota: { cuota_id: c.id, importe: 1, fecha_vencimiento: "2026-12-10", anulada: true },
      agregar_cuota: { afiliado_id: a.id, anio: 2026, mes: 1 }, registrar_pago: { cuota_id: c.id, medio: "efectivo", fecha: "2026-12-24" },
      deshacer_pago: { pago_id: c.id }, quitar_categoria: { categoria_id: cat["Categoría 1"] }, quitar_ficha: { afiliado_id: a.id }, guardar_permisos: { user_id: a.userId, permisos: ["pagos"] }, nombrar_administrador: { email: a.email }, quitar_administrador: { user_id: admin.userId },
    })) await expect(hacer(accion, d, a.ctx), accion).rejects.toThrow("no_autorizado");
    for (const sql of ["update configuracion set cambio_hasta=31", "delete from cambios", `update afiliados set categoria_id='${cat["Categoría 3"]}'`,
      `select cambiar_categoria('${a.userId}','${cat["Categoría 3"]}')`, "select fijar_actor(null,'x')", "select anotar('x','x',null,null,null)"]) {
      await expect(e.como(a.userId, sql), sql).rejects.toThrow(/permission denied/);
    }
    expect(await e.como(a.userId, "select cambio_hasta from configuracion")).toHaveLength(1);
  });
});
