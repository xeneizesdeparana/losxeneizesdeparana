import { beforeAll, describe, expect, it } from "vitest";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { suscripcion } from "../supabase/functions/suscripcion/manejador.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>;
let admin: Awaited<ReturnType<typeof e.registrar>>;
let cat: Record<string, string>;
beforeAll(async () => {
  e = await crearEntorno();
  admin = await e.registrar("Admin");
  const [{ email }] = await e.filas("select email from auth.users where id=$1", [admin.userId]);
  await e.rpc("hacer_administrador", { p_email: email });
  cat = Object.fromEntries((await e.filas("select nombre, id from categorias")).map((c) => [c.nombre, c.id]));
}, 60_000);

const aprobar = (user_id: string, extra = {}, quien = admin.ctx) =>
  administracion(quien, { accion: "aprobar", user_id, nombre: "Beto", apellido: "Nuevo", categoria_id: cat["Categoría 1"], fecha_alta: "2026-10-05", ...extra }) as Promise<{ afiliado_id: string; numero_afiliado: number }>;

describe("registro", () => {
  it("crea solo una solicitud e ignora número y categoría enviados por el navegador", async () => {
    const n = await e.registrar();
    expect(await e.como(n.userId, "select nombre, estado from solicitudes")).toEqual([{ nombre: "Beto", estado: "pendiente" }]);
    expect(await e.como(n.userId, "select 1 from afiliados")).toHaveLength(0);
  });
  it("espera a que el correo esté confirmado", async () => {
    const n = await e.registrar("Beto", false);
    expect(await e.filas("select 1 from solicitudes where user_id=$1", [n.userId])).toHaveLength(0);
    await e.db.query("update auth.users set email_confirmed_at=now() where id=$1", [n.userId]);
    expect(await e.filas("select 1 from solicitudes where user_id=$1", [n.userId])).toHaveLength(1);
  });
});

describe("administración", () => {
  it("aprueba, asigna números correlativos y emite las cuotas desde el alta", async () => {
    const [x, y] = [await e.registrar(), await e.registrar()];
    const r = await aprobar(x.userId), s = await aprobar(y.userId);
    expect(s.numero_afiliado).toBe(r.numero_afiliado + 1);
    expect((await e.cuotas(r.afiliado_id)).length).toBeGreaterThanOrEqual(3);
    await expect(aprobar(x.userId)).rejects.toThrow("solicitud_resuelta");
  });
  it("valida fecha, categoría y nombre", async () => {
    const x = await e.registrar();
    await expect(aprobar(x.userId, { fecha_alta: "2999-01-01" })).rejects.toThrow("fecha_invalida");
    await expect(aprobar(x.userId, { categoria_id: x.userId })).rejects.toThrow("categoria_invalida");
    await expect(aprobar(x.userId, { nombre: " " })).rejects.toThrow("nombre_invalido");
  });
  it("rechaza, y una rechazada se puede aprobar después", async () => {
    const x = await e.registrar();
    await administracion(admin.ctx, { accion: "rechazar", user_id: x.userId });
    expect(await e.como(x.userId, "select estado from solicitudes")).toEqual([{ estado: "rechazada" }]);
    await aprobar(x.userId);
  });
  it("quien no administra no puede actuar ni ver a otras personas", async () => {
    const x = await e.registrar(), y = await e.registrar();
    await expect(aprobar(x.userId, {}, x.ctx)).rejects.toThrow("no_autorizado");
    await expect(administracion(x.ctx, { accion: "rechazar", user_id: y.userId })).rejects.toThrow("no_autorizado");
    await expect(administracion(x.ctx, { accion: "actualizar", afiliado_id: x.userId, categoria_id: x.userId, estado: "activo" })).rejects.toThrow("no_autorizado");
    await expect(e.como(x.userId, "select seguimiento(2026)")).rejects.toThrow("no_autorizado");
    expect(await e.como(x.userId, "select 1 from solicitudes")).toHaveLength(1);
    expect(await e.como(x.userId, "select 1 from administradores")).toHaveLength(0);
    for (const sql of [
      `insert into administradores(user_id) values ('${x.userId}')`,
      "update solicitudes set estado='aprobada'",
      "select hacer_administrador('x')",
      `select aprobar_solicitud('${admin.userId}','${x.userId}','a','b','${x.userId}',current_date)`,
    ]) await expect(e.como(x.userId, sql), sql).rejects.toThrow(/permission denied/);
  });
  it("sigue las cuotas de todos, con deuda y meses", async () => {
    const a = await e.afiliado("Categoría 2", "2026-10-01");
    const [c] = await e.cuotas(a.id);
    await e.db.query("insert into pagos(cuota_id,afiliado_id,modalidad,importe,estado,fecha_confirmacion) values ($1,$2,'manual',8000,'aprobado',now())", [c.id, a.id]);
    await e.rpc("recalcular_cuota", { p_cuota: c.id });
    const [{ r }] = await e.como(admin.userId, "select seguimiento(2026) as r");
    const fila = r.find((f: any) => f.id === a.id);
    expect(fila.meses["10"]).toBe("pagada");
    expect(fila.meses["11"]).toBe("vencida");
    expect(fila.deuda).toBe(fila.vencidas * 8000);
    expect((await e.como(admin.userId, "select 1 from pagos")).length).toBeGreaterThan(0);
  });
  it("cambia la categoría sin tocar lo emitido y la baja cancela el débito", async () => {
    const a = await e.afiliado("Categoría 1");
    const { url } = await suscripcion(a.ctx, { accion: "crear", email: "p@ejemplo.test" }) as { url: string };
    const id = new URL(url).searchParams.get("preapproval_id")!;
    e.mp.autorizar(id);
    await e.notificar(a.ctx, "suscripciones", "subscription_preapproval", id);
    await administracion(admin.ctx, { accion: "actualizar", afiliado_id: a.id, categoria_id: cat["Categoría 3"], estado: "activo" });
    expect((await e.cuotas(a.id))[0].importe).toBe(5000);
    e.mp.falla = { ruta: /preapproval/, estado: 500 };
    expect(await administracion(admin.ctx, { accion: "actualizar", afiliado_id: a.id, categoria_id: cat["Categoría 3"], estado: "baja" })).toEqual({ debito_ajustado: false });
    e.mp.falla = null;
    await administracion(admin.ctx, { accion: "actualizar", afiliado_id: a.id, categoria_id: cat["Categoría 3"], estado: "baja" });
    expect(e.mp.suscripciones.get(id).status).toBe("cancelled");
  });
});
