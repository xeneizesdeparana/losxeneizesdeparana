import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { donar } from "../supabase/functions/donar/manejador.ts";
import { mantenimiento } from "../supabase/functions/mantenimiento/manejador.ts";
import { ErrorNegocio } from "../supabase/functions/_shared/tipos.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>, a: Awaited<ReturnType<typeof e.afiliado>>;
let general: any, noticia: string;
const correo = async (id: string) => (await e.filas("select email from auth.users where id=$1", [id]))[0].email as string;
const hacer = (quien: any, accion: string, d: object = {}) => administracion(quien.ctx, { accion, ...d }) as Promise<any>;
const admin = async (permiso: string) => {
  const x = await e.registrar(permiso);
  await hacer(general, "nombrar_administrador", { email: await correo(x.userId), permisos: [permiso] });
  return x;
};
const datos = { titulo: "Viaje", texto: "Ayudanos", instagram: "", publicada: true, donar: true };
const publicar = async (d: object = {}, noticia_id?: string) => (await hacer(general, "guardar_noticia", { noticia_id, datos: { ...datos, ...d } })).id as string;
const crear = async (importe: unknown = 1500, quien = a) => {
  const r = await donar(quien.ctx, { accion: "crear", noticia_id: noticia, importe }) as any;
  return { id: r.donacion_id as string, orden: new URL(r.url).searchParams.get("order_id")! };
};
const fila = async (id: string) => (await e.filas("select * from donaciones where id=$1", [id]))[0];
const cuotas = async () => JSON.stringify([await e.cuotas(a.id), await e.pagos(a.id)]);

beforeAll(async () => {
  e = await crearEntorno();
  general = await e.registrar("General");
  await e.rpc("hacer_administrador", { p_email: await correo(general.userId) });
}, 60_000);
beforeEach(async () => { a = await e.afiliado(); noticia = await publicar(); e.mp.falla = null; });

describe("donaciones", () => {
  it("cobra el importe elegido y se confirma solo con Mercado Pago, sin tocar cuotas", async () => {
    const antes = await cuotas(), d = await crear("1500.50");
    expect(e.mp.ordenes.get(d.orden)).toMatchObject({ total_amount: "1500.50", items: [{ title: "Donación a la peña" }] });
    // Volver sin pagar no la confirma, diga lo que diga la dirección.
    expect(await donar(a.ctx, { accion: "estado", donacion_id: d.id, status: "approved" })).toMatchObject({ estado: "creado" });
    e.mp.orden(d.orden, "processed", "accredited");
    expect((await e.notificar(a.ctx, "order", d.orden)).status).toBe(200);
    expect(await fila(d.id)).toMatchObject({ estado: "aprobado", importe: "1500.50", noticia: "Viaje", nombre: "Ana" });
    expect(await cuotas()).toBe(antes);
    e.mp.orden(d.orden, "refunded", "refunded");
    await e.notificar(a.ctx, "order", d.orden);
    expect((await fila(d.id)).estado).toBe("reintegrado");
  });
  it("un rechazo que se puede reintentar no queda como acreditándose", async () => {
    const d = await crear();
    e.mp.orden(d.orden, "action_required", "waiting_retry");
    expect(await donar(a.ctx, { accion: "estado", donacion_id: d.id })).toMatchObject({ estado: "creado", detalle: "waiting_retry" });
    expect((await crear()).orden).toBe(d.orden);
  });
  it("no tiene mínimo, pero no acepta cero, negativos ni textos", async () => {
    expect((await fila((await crear(0.01)).id)).importe).toBe("0.01");
    for (const malo of [0, -5, "", "abc", null, 1e12, 0.001]) await expect(crear(malo), String(malo)).rejects.toThrow("importe_invalido");
  });
  it("repetir el toque usa el mismo checkout; otro importe abre otro", async () => {
    const d = await crear(100);
    expect(await crear(100)).toEqual(d);
    expect((await crear(200)).id).not.toBe(d.id);
  });
  it("solo en noticias publicadas con el botón activado y para afiliados", async () => {
    await publicar({ donar: false }, noticia);
    await expect(crear()).rejects.toThrow("donacion_no_disponible");
    await publicar({ publicada: false }, noticia);
    await expect(crear()).rejects.toThrow("donacion_no_disponible");
    await publicar({}, noticia);
    await expect(crear(10, await e.registrar() as any)).rejects.toThrow("afiliado_no_vinculado");
    const sinCuenta = { ...a.ctx, conexion: { ...a.ctx.conexion, exigir: async () => { throw new ErrorNegocio("cobro_no_conectado"); } } };
    await expect(donar(sinCuenta, { accion: "crear", noticia_id: noticia, importe: 10 })).rejects.toThrow("cobro_no_conectado");
  });
  it("un importe distinto al pedido queda en revisión", async () => {
    const d = await crear(1000);
    e.mp.orden(d.orden, "processed", "accredited", { total_paid_amount: "1.00" });
    await e.notificar(a.ctx, "order", d.orden);
    expect((await fila(d.id)).estado).toBe("observado");
    expect((await e.incidencias()).some((i) => i.recurso_id === d.orden)).toBe(true);
  });
  it("si Mercado Pago no acepta el importe, lo avisa y no deja nada abierto", async () => {
    e.mp.falla = { ruta: /POST \/v1\/orders/, estado: 400 };
    await expect(crear(1)).rejects.toThrow("donacion_rechazada");
    expect((await e.filas("select estado from donaciones where afiliado_id=$1", [a.id]))[0].estado).toBe("cancelado");
  });
  it("la tarea diaria repara un aviso perdido", async () => {
    const d = await crear();
    e.mp.orden(d.orden, "processed", "accredited");
    await mantenimiento(a.ctx);
    expect((await fila(d.id)).estado).toBe("aprobado");
  });
  it("cada persona ve las suyas y el panel exige el permiso de pagos", async () => {
    const d = await crear(300), otro = await e.afiliado(), redactor = await admin("noticias"), tesorero = await admin("pagos");
    e.mp.orden(d.orden, "processed", "accredited");
    await e.notificar(a.ctx, "order", d.orden);
    const ve = async (u: any) => (await e.como(u.userId, `select 1 from donaciones where id='${d.id}'`)).length;
    expect([await ve(a), await ve(otro), await ve(redactor), await ve(tesorero), await ve(general)]).toEqual([1, 0, 0, 1, 1]);
    await expect(donar(otro.ctx, { accion: "estado", donacion_id: d.id })).rejects.toThrow("pago_inexistente");
    await expect(e.como(redactor.userId, "select resumen_donaciones()")).rejects.toThrow("no_autorizado");
    await expect(e.como(a.userId, "update donaciones set estado='aprobado'")).rejects.toThrow(/permission denied/);
    const suma = async () => (await e.como(tesorero.userId, "select resumen_donaciones() as r"))[0].r;
    expect((await suma()).find((x: any) => x.noticia_id === noticia)).toMatchObject({ total: 300, cantidad: 1 });
    // El dinero sigue registrado aunque se elimine la noticia.
    await hacer(general, "quitar_noticia", { noticia_id: noticia });
    expect(await fila(d.id)).toMatchObject({ noticia_id: null, noticia: "Viaje", estado: "aprobado" });
  });
  it("el botón se ofrece solo con una cuenta conectada que funcione", async () => {
    const puede = async () => (await e.como(a.userId, "select se_puede_donar() as r"))[0].r;
    expect(await puede()).toBe(false);
    await e.db.exec("insert into conexion_mp(cuenta, acceso, vence) values ('1','x', now() + interval '1 day')");
    expect(await puede()).toBe(true);
    await e.db.exec("update conexion_mp set caida = true");
    expect(await puede()).toBe(false);
    await e.db.exec("delete from conexion_mp");
  });
  it("con una donación en marcha no se puede cambiar de cuenta", async () => {
    await e.db.exec("delete from donaciones; delete from pagos; delete from suscripciones;");
    const abiertos = () => e.rpc<boolean>("hay_cobros_abiertos_mp");
    expect(await abiertos()).toBe(false);
    const d = await crear();
    expect(await abiertos()).toBe(true);
    e.mp.orden(d.orden, "canceled", "canceled");
    await e.notificar(a.ctx, "order", d.orden);
    expect(await abiertos()).toBe(false);
  });
});
