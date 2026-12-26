import { beforeAll, expect, it } from "vitest";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>, general: any, otro: any, a: any;
const hacer = (quien: any, accion: string, d: object) => administracion(quien.ctx, { accion, ...d }) as Promise<any>;
const ver = async () => e.db.transaction(async (tx) => { await tx.exec("set local role anon"); return (await tx.query<any>("select public.ver_estado_app() as r")).rows[0].r; });
const correo = async (id: string) => (await e.filas("select email from auth.users where id=$1", [id]))[0].email;
const dia = async (n: number) => (await e.filas("select (hoy_argentina() + $1::int)::text as d", [n]))[0].d as string;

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
  const datos = { activo: true, titulo: "Aviso", texto: "Hola", desde: await dia(0), hasta: await dia(2) };
  await expect(hacer(otro, "aviso", datos)).rejects.toThrow("sin_permiso");
  await expect(hacer(general, "aviso", { ...datos, hasta: await dia(-1) })).rejects.toThrow("datos_invalidos");
  await expect(hacer(general, "aviso", { ...datos, titulo: " " })).rejects.toThrow("datos_invalidos");
  await hacer(general, "aviso", datos);
  const { aviso } = await ver();
  expect(aviso).toMatchObject({ titulo: "Aviso", texto: "Hola" });
  await hacer(general, "aviso", { ...datos, hasta: await dia(5) });
  expect((await ver()).aviso.id).toBe(aviso.id);
  await hacer(general, "aviso", { ...datos, texto: "Otro" });
  expect((await ver()).aviso.id).not.toBe(aviso.id);
  await hacer(general, "aviso", { ...datos, desde: await dia(1) });
  expect((await ver()).aviso).toBeNull();
  await hacer(general, "aviso", { ...datos, activo: false });
  expect((await ver()).aviso).toBeNull();
});

it("la configuración completa la lee solo la general", async () => {
  expect(await e.como(general.userId, "select 1 as x from public.estado_app")).toHaveLength(1);
  for (const x of [otro, a]) expect(await e.como(x.userId, "select 1 as x from public.estado_app")).toHaveLength(0);
});
