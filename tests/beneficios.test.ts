import { randomUUID } from "node:crypto";
import { beforeAll, expect, it } from "vitest";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>, general: any, promotor: any, redactor: any, cat: string[];
const correo = async (id: string) => (await e.filas("select email from auth.users where id=$1", [id]))[0].email as string;
const hacer = (quien: any, accion: string, d: object = {}) => administracion(quien.ctx, { accion, ...d }) as Promise<any>;
const admin = async (permiso: string) => {
  const x = await e.registrar(permiso);
  await hacer(general, "nombrar_administrador", { email: await correo(x.userId), permisos: [permiso] });
  return x;
};
const subir = async (u: any, carpeta: string) => {
  const ruta = `${carpeta}/${randomUUID()}.webp`;
  await e.como(u.userId, `insert into storage.objects(bucket_id, name) values ('publicas', '${ruta}')`);
  return ruta;
};
const datos = { titulo: "Categoría 1", detalle: "", categorias: null as string[] | null, publicado: true, negocios: [{ logo: null as string | null, nombre: "Kiosco", descuento: "20%", direccion: "" }] };
const guardar = (d: object = {}, beneficio_id?: string, quien = promotor) => hacer(quien, "guardar_beneficio", { beneficio_id, datos: { ...datos, ...d } });
const ve = async (u: any, id: string) => (await e.como(u.userId, `select id from beneficios where id = '${id}'`)).length === 1;

beforeAll(async () => {
  e = await crearEntorno();
  general = await e.registrar("General");
  await e.rpc("hacer_administrador", { p_email: await correo(general.userId) });
  promotor = await admin("beneficios"); redactor = await admin("noticias");
  cat = (await e.filas("select id from categorias order by nombre")).map((c) => c.id);
}, 60_000);

it("cada persona ve solo los beneficios publicados de su categoría y los de todas", async () => {
  const uno = await e.afiliado("Categoría 1"), dos = await e.afiliado("Categoría 2"), afuera = await e.registrar();
  const todas = (await guardar()).id, primera = (await guardar({ categorias: [cat[0]] })).id, oculta = (await guardar({ publicado: false })).id;
  const mira = async (u: any) => [await ve(u, todas), await ve(u, primera), await ve(u, oculta)];
  expect(await mira(uno)).toEqual([true, true, false]);
  expect(await mira(dos)).toEqual([true, false, false]);
  expect(await mira(afuera)).toEqual([false, false, false]);
  expect(await mira(promotor)).toEqual([true, true, true]);
  await e.db.query("update afiliados set estado='baja' where id=$1", [uno.id]);
  expect(await mira(uno)).toEqual([false, false, false]);
});
it("se edita, se elimina y queda anotado", async () => {
  const { id } = await guardar();
  await guardar({ negocios: [{ ...datos.negocios[0], descuento: "30%" }] }, id);
  const [c] = await e.filas("select antes, despues from cambios where tema='beneficio' order by id desc limit 1");
  expect(c).toEqual({ antes: { negocios: ["Kiosco, 20%"] }, despues: { negocios: ["Kiosco, 30%"] } });
  await hacer(promotor, "quitar_beneficio", { beneficio_id: id });
  expect(await ve(promotor, id)).toBe(false);
  await expect(guardar({}, id)).rejects.toThrow("beneficio_inexistente");
});
it("rechaza datos incompletos y logos que no existen", async () => {
  await expect(guardar({ categorias: [] })).rejects.toThrow("beneficio_sin_categoria");
  await expect(guardar({ titulo: " " })).rejects.toThrow("datos_invalidos");
  await expect(guardar({ negocios: [{ ...datos.negocios[0], nombre: "" }] })).rejects.toThrow("datos_invalidos");
  const con = (logo: string) => guardar({ negocios: [{ ...datos.negocios[0], logo }] });
  await expect(con(`beneficios/${randomUUID()}.webp`)).rejects.toThrow("foto_invalida");
  await expect(con(await subir(redactor, "carrusel"))).rejects.toThrow("foto_invalida");
  await con(await subir(promotor, "beneficios"));
});
it("cada permiso alcanza solo a lo suyo", async () => {
  const a = await e.afiliado();
  await expect(guardar({}, undefined, redactor)).rejects.toThrow("sin_permiso");
  await expect(hacer(promotor, "carrusel", { fotos: [] })).rejects.toThrow("sin_permiso");
  for (const [u, carpeta] of [[a, "beneficios"], [a, "carrusel"], [redactor, "beneficios"], [promotor, "carrusel"], [promotor, "otra"]] as const) await expect(subir(u, carpeta)).rejects.toThrow(/row-level security/);
  await expect(e.como(a.userId, "delete from beneficios where true")).rejects.toThrow(/permission denied/);
});
it("el carrusel arranca con seis fotos provisorias y se ordena, agrega y vacía", async () => {
  const leer = async () => (await e.filas("select carrusel from configuracion"))[0].carrusel;
  expect(await leer()).toHaveLength(6);
  const foto = await subir(redactor, "carrusel"), fotos = [{ foto, texto: "Viaje" }, { foto: "provisoria-3", texto: "" }];
  await hacer(redactor, "carrusel", { fotos });
  expect(await leer()).toEqual(fotos);
  for (const mala of ["https://otro.test/x.webp", `carrusel/${randomUUID()}.webp`, "provisoria-9"]) await expect(hacer(redactor, "carrusel", { fotos: [{ foto: mala, texto: "" }] })).rejects.toThrow("foto_invalida");
  await hacer(redactor, "carrusel", { fotos: [] });
  expect(await leer()).toEqual([]);
});
