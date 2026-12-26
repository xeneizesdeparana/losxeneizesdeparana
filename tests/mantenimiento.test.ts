import { beforeAll, expect, it } from "vitest";
import { diaHora, fechaHora } from "../src/comun/formato.ts";
import { anotarVisto, olvidarVisita, tocaMostrar } from "../src/mantenimiento/visto.ts";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>, general: any, otro: any, a: any;
const hacer = (quien: any, accion: string, d: object) => administracion(quien.ctx, { accion, ...d }) as Promise<any>;
const ver = async () => e.db.transaction(async (tx) => { await tx.exec("set local role anon"); return (await tx.query<any>("select public.ver_estado_app() as r")).rows[0].r; });
const correo = async (id: string) => (await e.filas("select email from auth.users where id=$1", [id]))[0].email;
/** Dentro de n horas, como lo manda el panel. */
const en = (n: number) => diaHora(new Date(Date.now() + n * 3_600_000));

beforeAll(async () => {
  e = await crearEntorno();
  general = await e.registrar("General"); otro = await e.registrar("Otra"); a = await e.afiliado();
  await e.rpc("hacer_administrador", { p_email: await correo(general.userId) });
  await hacer(general, "nombrar_administrador", { email: await correo(otro.userId), permisos: ["reglas", "noticias", "cambios"] });
}, 60_000);

it("solo la general lo activa, y mientras dura solo opera ella", async () => {
  const datos = { activo: true, titulo: "Volvemos pronto", texto: "Estamos trabajando." };
  for (const x of [otro, a]) await expect(hacer(x, "mantenimiento", datos)).rejects.toThrow(/sin_permiso|no_autorizado/);
  expect((await ver()).mantenimiento).toBeNull();
  await e.rpc("exigir_app_abierta", { p_user: a.userId });
  await hacer(general, "mantenimiento", datos);
  expect((await ver()).mantenimiento).toEqual({ titulo: "Volvemos pronto", texto: "Estamos trabajando." });
  for (const x of [otro, a]) await expect(e.rpc("exigir_app_abierta", { p_user: x.userId })).rejects.toThrow("en_mantenimiento");
  await e.rpc("exigir_app_abierta", { p_user: general.userId });
  await hacer(general, "mantenimiento", { ...datos, activo: false });
  await e.rpc("exigir_app_abierta", { p_user: a.userId });
  expect((await e.filas("select antes, despues, de_general from cambios where tema='mantenimiento' order by id desc limit 1"))[0])
    .toEqual({ antes: { activo: true }, despues: { activo: false }, de_general: true });
});

it("el aviso se ve solo entre sus fechas y vuelve a salir si cambia", async () => {
  const datos = { activo: true, titulo: "Aviso", texto: "Hola", desde: en(-1), hasta: en(2) };
  await expect(hacer(otro, "aviso", datos)).rejects.toThrow("sin_permiso");
  await expect(hacer(general, "aviso", { ...datos, hasta: en(-2) })).rejects.toThrow("datos_invalidos");
  await expect(hacer(general, "aviso", { ...datos, titulo: " " })).rejects.toThrow("datos_invalidos");
  await hacer(general, "aviso", datos);
  const { aviso } = await ver();
  expect(aviso).toMatchObject({ titulo: "Aviso", texto: "Hola" });
  await hacer(general, "aviso", { ...datos, hasta: en(5) });
  expect((await ver()).aviso.id).toBe(aviso.id);
  await hacer(general, "aviso", { ...datos, texto: "Otro" });
  expect((await ver()).aviso.id).not.toBe(aviso.id);
  await hacer(general, "aviso", { ...datos, desde: en(1) });
  expect((await ver()).aviso).toBeNull();
  await hacer(general, "aviso", { ...datos, desde: en(-2), hasta: en(-1) });
  expect((await ver()).aviso).toBeNull();
  for (const mala of ["2027-04-12", "2027-04-12T24:00", "2027-02-30T10:00", "", null]) await expect(hacer(general, "aviso", { ...datos, hasta: mala })).rejects.toThrow("fecha_invalida");
  await hacer(general, "aviso", { ...datos, activo: false });
  expect((await ver()).aviso).toBeNull();
});

it("guarda cada cuánto se repite, sin volver a contarlo como nuevo", async () => {
  const datos = { activo: true, titulo: "Aviso", texto: "Repetido", desde: en(-1), hasta: en(2) };
  await hacer(general, "aviso", datos);
  const { aviso } = await ver();
  expect(aviso.cada_horas).toBeNull();
  await hacer(general, "aviso", { ...datos, cada_horas: 48 });
  expect((await ver()).aviso).toEqual({ ...aviso, cada_horas: 48 });
  expect((await e.filas("select antes, despues from cambios where tema='aviso' order by id desc limit 1"))[0])
    .toEqual({ antes: { repeticion: "Una sola vez" }, despues: { repeticion: "Cada 2 días" } });
  for (const mala of [-1, 721, 1.5, "x"]) await expect(hacer(general, "aviso", { ...datos, cada_horas: mala })).rejects.toThrow();
  await hacer(general, "aviso", { ...datos, cada_horas: 0 });
  expect((await ver()).aviso.cada_horas).toBe(0);
});

it("el día y la hora se guardan y se leen en hora argentina, en 24 h", async () => {
  await hacer(general, "aviso", { activo: true, titulo: "Aviso", texto: "Horario", desde: "2027-04-12T00:00", hasta: "2027-04-12T23:55" });
  const [f] = await e.filas("select aviso_desde as d, aviso_hasta as h from estado_app");
  expect([diaHora(f.d), diaHora(f.h)]).toEqual(["2027-04-12T00:00", "2027-04-12T23:55"]);
  expect([fechaHora(f.d), fechaHora(f.h)]).toEqual(["12/04/2027 a las 00:00", "12/04/2027 a las 23:55"]);
  expect((await e.filas("select despues from cambios where tema='aviso' order by id desc limit 1"))[0].despues).toMatchObject({ desde: "12/04/2027 00:00", hasta: "12/04/2027 23:55" });
});

it("cada cuenta lleva su propia cuenta del aviso", () => {
  const una = { id: "x", cada_horas: null }, cada2 = { id: "x", cada_horas: 2 }, siempre = { id: "x", cada_horas: 0 }, H = 3_600_000;
  anotarVisto("general", "x", 0);
  expect(tocaMostrar("general", una, 900 * H)).toBe(false);
  expect(tocaMostrar("emanuel", una, 0)).toBe(true);
  expect(tocaMostrar("general", { ...una, id: "nuevo" }, 0)).toBe(true);
  expect(tocaMostrar("general", cada2, 2 * H - 1)).toBe(false);
  expect(tocaMostrar("general", cada2, 2 * H)).toBe(true);
  expect(tocaMostrar("general", siempre, 900 * H)).toBe(false);
  olvidarVisita();
  expect(tocaMostrar("general", siempre, 0)).toBe(true);
});

it("la configuración completa la lee solo la general", async () => {
  expect(await e.como(general.userId, "select 1 as x from public.estado_app")).toHaveLength(1);
  for (const x of [otro, a]) expect(await e.como(x.userId, "select 1 as x from public.estado_app")).toHaveLength(0);
});
