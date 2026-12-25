import { expect, it } from "vitest";
import { crearEntorno } from "./apoyo.ts";

it("sin cuenta se lee una publicación por su enlace, y nada más", async () => {
  const e = await crearEntorno();
  const alta = async (publicada: boolean) => (await e.filas(`insert into noticias(titulo, texto, publicada, fecha_publicacion) values ('T', 'Texto', $1, now()) returning id`, [publicada]))[0].id;
  const visible = await alta(true), borrador = await alta(false);
  const anonimo = (sql: string) => e.db.transaction(async (tx) => { await tx.exec("set local role anon"); return (await tx.query<any>(sql)).rows; });
  const leer = async (id: string) => (await anonimo(`select public.publicacion('${id}') as r`))[0].r;
  expect(await leer(visible)).toMatchObject({ noticia: { titulo: "T", texto: "Texto" }, ajustes: { noticias_boton: expect.any(String) } });
  expect((await leer(borrador)).noticia).toBeNull();
  expect((await leer("11111111-1111-4111-8111-111111111111")).noticia).toBeNull();
  for (const t of ["noticias", "configuracion", "afiliados", "datos_personales"]) await expect(anonimo(`select * from public.${t}`)).rejects.toThrow(/permission denied/);
});
