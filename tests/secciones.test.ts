import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>;
let general: any, sorteador: any, redactor: any;
let cat: string[];
const correo = async (id: string) => (await e.filas("select email from auth.users where id=$1", [id]))[0].email as string;
const hacer = (quien: any, accion: string, d: object = {}) => administracion(quien.ctx, { accion, ...d }) as Promise<any>;
const admin = async (permiso: string) => {
  const x = await e.registrar(permiso);
  await hacer(general, "nombrar_administrador", { email: await correo(x.userId), permisos: [permiso] });
  return x;
};
const grupo = (i: number | null, premios = ["Camiseta"], participan = "al_dia") => ({ categoria_id: i === null ? null : cat[i], participan, premios });
const crear = async (grupos: object[], nombre = "Sorteo Diciembre") =>
  (await hacer(sorteador, "guardar_sorteo", { datos: { nombre, detalle: "", grupos } })).id as string;
const ganadores = (id: string) => e.filas("select * from sorteo_ganadores where sorteo_id=$1 order by orden", [id]);
const estado = async (id: string) => (await e.filas("select estado from sorteos where id=$1", [id]))[0]?.estado;
/** Deja a la persona con una cuota vencida sin pagar. */
const endeudar = (id: string) => e.db.query("update cuotas set fecha_vencimiento = hoy_argentina() - 1 where afiliado_id=$1", [id]);

beforeAll(async () => {
  e = await crearEntorno();
  general = await e.registrar("General");
  await e.rpc("hacer_administrador", { p_email: await correo(general.userId) });
  sorteador = await admin("sorteos");
  redactor = await admin("noticias");
  cat = (await e.filas("select id from categorias order by nombre")).map((c) => c.id);
}, 60_000);
beforeEach(() => e.db.exec("update afiliados set estado='baja'; delete from sorteos;"));

describe("sorteos", () => {
  it("saca todos los ganadores de una vez, cada uno de su categoría y sin deudas", async () => {
    const gente = await Promise.all([1, 1, 1, 2, 2, 3].map((n) => e.afiliado(`Categoría ${n}`)));
    await endeudar(gente[0].id);
    const id = await crear([grupo(0, ["Camiseta", "Bufanda"]), grupo(1), grupo(2)]);
    await hacer(sorteador, "sortear", { sorteo_id: id });
    const g = await ganadores(id);
    expect(g.map((x) => [x.categoria, x.premio, x.participantes])).toEqual([
      ["Categoría 1", "Camiseta", 2], ["Categoría 1", "Bufanda", 2], ["Categoría 2", "Camiseta", 2], ["Categoría 3", "Camiseta", 1]]);
    expect(new Set(g.map((x) => x.afiliado_id)).size).toBe(4);
    expect(g.map((x) => x.afiliado_id)).not.toContain(gente[0].id);
    expect(g[3]).toMatchObject({ afiliado_id: gente[5].id, nombre: "Ana", apellido: "Prueba" });
    expect(g[3].numero_afiliado).toBeGreaterThan(0);
  });
  it("con 'todos' entra quien debe; suspendidos y bajas nunca", async () => {
    const debe = await e.afiliado("Categoría 1"), susp = await e.afiliado("Categoría 1");
    await endeudar(debe.id);
    await e.db.query("update afiliados set estado='suspendido' where id=$1", [susp.id]);
    const id = await crear([grupo(0, ["A", "B"])]);
    await expect(hacer(sorteador, "sortear", { sorteo_id: id })).rejects.toThrow("sin_participantes");
    expect(await estado(id)).toBe("borrador");
    await hacer(sorteador, "guardar_sorteo", { sorteo_id: id, datos: { nombre: "Otro", grupos: [grupo(0, ["A", "B"], "todos")] } });
    await hacer(sorteador, "sortear", { sorteo_id: id });
    // Un premio queda vacante porque hay una sola persona.
    expect((await ganadores(id)).map((x) => x.afiliado_id)).toEqual([debe.id, null]);
  });
  it("una cuota vencida pagada, anulada o por vencer no es deuda", async () => {
    const [a, b] = [await e.afiliado("Categoría 1"), await e.afiliado("Categoría 1")];
    await e.afiliado("Categoría 1");
    await endeudar(a.id); await endeudar(b.id);
    await hacer(general, "registrar_pago", { cuota_id: (await e.cuotas(a.id))[0].id, medio: "efectivo", fecha: "2026-10-01" });
    await e.db.query("update cuotas set anulada=true, estado='anulada' where afiliado_id=$1", [b.id]);
    const r = (await e.como(sorteador.userId, "select participantes_sorteo() as r"))[0].r[cat[0]];
    expect(r).toEqual({ al_dia: 3, todos: 3 });
  });
  it("nadie gana dos veces aunque haya un premio entre todas las categorías", async () => {
    await e.afiliado("Categoría 1"); await e.afiliado("Categoría 1"); await e.afiliado("Categoría 2");
    for (let i = 0; i < 10; i++) {
      const id = await crear([grupo(0), grupo(null, ["Viaje", "Cena"])]);
      await hacer(sorteador, "sortear", { sorteo_id: id });
      expect(new Set((await ganadores(id)).map((x) => x.afiliado_id)).size).toBe(3);
    }
  });
  it("todos tienen la misma chance", async () => {
    const gente = await Promise.all([1, 2, 3, 4].map(() => e.afiliado("Categoría 1"))), veces: Record<string, number> = {};
    const id = await crear([grupo(0)]);
    for (let i = 0; i < 400; i++) {
      await hacer(sorteador, "sortear", { sorteo_id: id, repetir: true });
      const g = (await ganadores(id))[0].afiliado_id;
      veces[g] = (veces[g] ?? 0) + 1;
    }
    // Se esperan 100 cada uno; 55 está a más de 5 desvíos.
    for (const p of gente) expect(veces[p.id]).toBeGreaterThan(55);
  });
  it("se ve recién al publicar, y solo entre afiliados y administración", async () => {
    const a = await e.afiliado("Categoría 1"), afuera = await e.registrar(), id = await crear([grupo(0)]);
    const ve = async (u: any) => [(await e.como(u.userId, "select 1 from sorteos")).length, (await e.como(u.userId, "select 1 from sorteo_ganadores")).length];
    await expect(hacer(sorteador, "publicar_sorteo", { sorteo_id: id, publicar: true })).rejects.toThrow("sorteo_sin_hacer");
    await hacer(sorteador, "sortear", { sorteo_id: id });
    expect([await ve(a), await ve(redactor), await ve(sorteador), await ve(general)]).toEqual([[0, 0], [0, 0], [1, 1], [1, 1]]);
    await hacer(sorteador, "publicar_sorteo", { sorteo_id: id, publicar: true });
    expect([await ve(a), await ve(redactor), await ve(afuera)]).toEqual([[1, 1], [1, 1], [0, 0]]);
    await hacer(sorteador, "publicar_sorteo", { sorteo_id: id, publicar: false });
    expect(await ve(a)).toEqual([0, 0]);
    expect(await e.como(a.userId, "select 1 from sorteo_automatico")).toHaveLength(0);
    await expect(e.como(a.userId, "select participantes_sorteo()")).rejects.toThrow("no_autorizado");
    await expect(e.como(a.userId, "select sortear(null, null, true)")).rejects.toThrow(/permission denied/);
    await expect(e.como(sorteador.userId, "update sorteo_ganadores set nombre='Yo'")).rejects.toThrow(/permission denied/);
  });
  it("no cambia ganadores sin querer ni después de publicar", async () => {
    await e.afiliado("Categoría 1");
    const id = await crear([grupo(0)]), sorteo_id = id, datos = { nombre: "Nuevo nombre", detalle: "x", grupos: [grupo(0)] };
    await hacer(sorteador, "sortear", { sorteo_id });
    await expect(hacer(sorteador, "sortear", { sorteo_id })).rejects.toThrow("sorteo_hecho");
    await hacer(sorteador, "guardar_sorteo", { sorteo_id, datos });
    expect(await ganadores(id)).toHaveLength(1);
    await hacer(sorteador, "publicar_sorteo", { sorteo_id, publicar: true });
    await expect(hacer(sorteador, "sortear", { sorteo_id, repetir: true })).rejects.toThrow("sorteo_publicado");
    await expect(hacer(sorteador, "guardar_sorteo", { sorteo_id, datos: { ...datos, grupos: [grupo(0, ["Otro"])] } })).rejects.toThrow("sorteo_publicado");
    await hacer(sorteador, "publicar_sorteo", { sorteo_id, publicar: false });
    await hacer(sorteador, "guardar_sorteo", { sorteo_id, datos: { ...datos, grupos: [grupo(0, ["Otro"])] } });
    expect([await estado(id), (await ganadores(id)).length]).toEqual(["borrador", 0]);
  });
  it("se elimina aunque esté publicado, y queda anotado quién había ganado", async () => {
    await e.afiliado("Categoría 1");
    const id = await crear([grupo(0)], "De prueba");
    await hacer(sorteador, "sortear", { sorteo_id: id });
    await hacer(sorteador, "publicar_sorteo", { sorteo_id: id, publicar: true });
    await hacer(sorteador, "quitar_sorteo", { sorteo_id: id });
    expect([await estado(id), (await ganadores(id)).length]).toEqual([undefined, 0]);
    const [c] = await e.filas("select antes from cambios where tema='sorteo_eliminado' and sujeto='De prueba'");
    expect(c.antes.ganadores[0]).toMatch(/^Categoría 1: Camiseta, Ana Prueba \(\d{4,}\)$/);
  });
  it("quitar la ficha de quien ganó no borra el resultado", async () => {
    const a = await e.afiliado("Categoría 1"), id = await crear([grupo(0)]);
    await hacer(sorteador, "sortear", { sorteo_id: id });
    await hacer(general, "quitar_ficha", { afiliado_id: a.id });
    expect((await ganadores(id))[0]).toMatchObject({ nombre: "Ana", afiliado_id: null });
  });
  it("rechaza sorteos mal armados y a quien no tiene el permiso", async () => {
    const mal = (grupos: unknown, nombre = "X") => hacer(sorteador, "guardar_sorteo", { datos: { nombre, grupos } });
    await expect(mal([])).rejects.toThrow("sorteo_sin_categorias");
    await expect(mal([grupo(0, [" "])])).rejects.toThrow("sorteo_sin_premios");
    await expect(mal([grupo(0), grupo(0)])).rejects.toThrow("datos_invalidos");
    await expect(mal([{ ...grupo(0), categoria_id: general.userId }])).rejects.toThrow("categoria_invalida");
    await expect(mal([grupo(0)], " ")).rejects.toThrow("datos_invalidos");
    const id = await crear([grupo(0)]);
    for (const [accion, d] of [["guardar_sorteo", { datos: { nombre: "X", grupos: [grupo(0)] } }], ["sortear", { sorteo_id: id }], ["publicar_sorteo", { sorteo_id: id, publicar: true }],
      ["quitar_sorteo", { sorteo_id: id }], ["sorteo_automatico", { datos: { activo: false, nombre: "X", dia: 1, hora: 1, publicar: true, grupos: [] } }]] as const) {
      await expect(hacer(redactor, accion, d), accion).rejects.toThrow("sin_permiso");
    }
  });
});

describe("sorteo automático", () => {
  const config = (d: object = {}) => hacer(sorteador, "sorteo_automatico", { datos: { activo: true, nombre: "Sorteo {mes}", detalle: "", dia: 31, hora: 20, publicar: true, grupos: [grupo(0)], ...d } });
  const correr = () => e.rpc<string | null>("ejecutar_sorteo_automatico");
  const vencer = () => e.db.exec("update sorteo_automatico set proximo='2026-11-30T23:00:00Z'");
  const proximo = async (dia: number, hora: number, desde: string) =>
    new Date((await e.filas("select proximo_sorteo($1,$2,$3::timestamptz) as t", [dia, hora, desde]))[0].t).toISOString();

  it("calcula el próximo en hora argentina, también en meses cortos", async () => {
    expect(await proximo(31, 20, "2026-11-10T12:00:00Z")).toBe("2026-11-30T23:00:00.000Z");
    expect(await proximo(31, 20, "2026-11-30T23:00:00Z")).toBe("2026-12-31T23:00:00.000Z");
    expect(await proximo(30, 22, "2027-02-01T12:00:00Z")).toBe("2027-03-01T01:00:00.000Z");
    expect(await proximo(1, 0, "2026-12-15T12:00:00Z")).toBe("2027-01-01T03:00:00.000Z");
  });
  it("sortea y publica una sola vez por mes; eliminarlo no lo repite", async () => {
    await e.afiliado("Categoría 1");
    await config();
    expect(await correr()).toBeNull();
    await vencer();
    const id = (await correr())!;
    expect((await e.filas("select nombre, estado, automatico from sorteos where id=$1", [id]))[0]).toEqual({ nombre: "Sorteo Noviembre", estado: "publicado", automatico: true });
    expect((await e.filas("select proximo > now() as ok from sorteo_automatico"))[0].ok).toBe(true);
    await hacer(sorteador, "quitar_sorteo", { sorteo_id: id });
    expect(await correr()).toBeNull();
  });
  it("puede dejarlo sin publicar, y sin participantes queda pendiente", async () => {
    await config({ publicar: false });
    await vencer();
    expect(await estado((await correr())!)).toBe("borrador");
    await e.afiliado("Categoría 1");
    await vencer();
    expect(await estado((await correr())!)).toBe("sorteado");
  });
  it("desactivado no corre, y se puede guardar sin premios", async () => {
    await config({ activo: false, grupos: [] });
    expect((await e.filas("select activo, proximo from sorteo_automatico"))[0]).toEqual({ activo: false, proximo: null });
    expect(await correr()).toBeNull();
    await expect(config({ grupos: [] })).rejects.toThrow("sorteo_sin_categorias");
  });
});

describe("noticias", () => {
  const datos = { titulo: "Asado", texto: "Nos juntamos.\nTraé amigos.", instagram: "", publicada: true };
  const guardar = (d: object = {}, quien = redactor, noticia_id?: string) => hacer(quien, "guardar_noticia", { noticia_id, datos: { ...datos, ...d } });
  it("se publica, se oculta sin cambiar de fecha y se elimina", async () => {
    const a = await e.afiliado(), afuera = await e.registrar();
    const ve = async (u: any) => (await e.como(u.userId, "select titulo from noticias")).length;
    const { id } = await guardar({ publicada: false });
    expect([await ve(a), await ve(redactor)]).toEqual([0, 1]);
    await guardar({}, redactor, id);
    const fecha = async () => String((await e.filas("select fecha_publicacion as f from noticias where id=$1", [id]))[0].f);
    const primera = await fecha();
    expect([await ve(a), await ve(afuera)]).toEqual([1, 0]);
    await guardar({ publicada: false }, redactor, id);
    expect(await ve(a)).toBe(0);
    await guardar({}, redactor, id);
    expect(await fecha()).toBe(primera);
    await hacer(redactor, "quitar_noticia", { noticia_id: id });
    expect(await ve(redactor)).toBe(0);
  });
  it("solo acepta enlaces de Instagram y les saca los datos de seguimiento", async () => {
    const enlace = async (instagram: string) => {
      const { id } = await guardar({ instagram });
      return (await e.filas("select instagram from noticias where id=$1", [id]))[0].instagram;
    };
    expect(await enlace("https://www.instagram.com/p/ABC123/?igsh=quien-comparte")).toBe("https://www.instagram.com/p/ABC123/");
    expect(await enlace("instagram.com/lapena")).toBe("https://www.instagram.com/lapena");
    expect(await enlace("http://m.instagram.com/reel/X1/#a")).toBe("https://www.instagram.com/reel/X1/");
    expect(await enlace("")).toBeNull();
    for (const malo of ["javascript:alert(1)", "https://instagram.com.otro.test/p/1", "https://otro.test/instagram.com/p", "https://yo@otro.test/", "https://www.instagram.com/", "hola"]) {
      await expect(enlace(malo), malo).rejects.toThrow("enlace_invalido");
    }
  });
  it("el botón es común y lo cambia solo quien tiene el permiso", async () => {
    await hacer(redactor, "boton_noticias", { boton: "Seguinos", enlace: "instagram.com/lapena" });
    expect((await e.filas("select noticias_boton as b, noticias_enlace as l from configuracion"))[0]).toEqual({ b: "Seguinos", l: "https://www.instagram.com/lapena" });
    await expect(hacer(redactor, "boton_noticias", { boton: " ", enlace: "" })).rejects.toThrow("datos_invalidos");
    await expect(hacer(sorteador, "boton_noticias", { boton: "X", enlace: "" })).rejects.toThrow("sin_permiso");
    await expect(guardar({}, sorteador)).rejects.toThrow("sin_permiso");
    await expect(guardar({ titulo: " " })).rejects.toThrow("datos_invalidos");
    const { id } = await guardar();
    await expect(hacer(sorteador, "quitar_noticia", { noticia_id: id })).rejects.toThrow("sin_permiso");
  });
  it("lo que hace la administración general no lo ve quien tiene el historial", async () => {
    const h = await admin("cambios");
    await guardar({ titulo: "De la general" }, general); await guardar({ titulo: "De redacción" });
    const vistos = (await e.como(h.userId, "select sujeto from cambios where tema='noticia_alta'")).map((c) => c.sujeto);
    expect(vistos).toContain("De redacción");
    expect(vistos).not.toContain("De la general");
  });
});
