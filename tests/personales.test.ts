import { beforeAll, describe, expect, it } from "vitest";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { miAfiliacion } from "../supabase/functions/mi-afiliacion/manejador.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>;
const DATOS = { dni: "30.111.222", fecha_nacimiento: "1983-07-26", telefono: "343 555-0000", domicilio: "Calle Falsa 123, Paraná" };
const LIMPIOS = { dni: "30111222", fecha_nacimiento: "1983-07-26", telefono: "3435550000", domicilio: "Calle Falsa 123, Paraná" };
const leer = async (id: string) => (await e.filas("select dni, fecha_nacimiento::text, telefono, domicilio from datos_personales where user_id=$1", [id]))[0];
const mios = (a: any, datos: object) => miAfiliacion(a.ctx, { accion: "datos", datos });
async function admin(permisos: string[] | null) {
  const a = await e.registrar("Admin");
  await e.db.query("insert into administradores(user_id, general, permisos) values ($1,$2,$3)", [a.userId, permisos === null, permisos ?? []]);
  return a;
}
beforeAll(async () => { e = await crearEntorno(); });

describe("datos personales", () => {
  it("el registro los guarda limpios al confirmar el correo", async () => {
    expect(await leer((await e.registrar("Ana", true, DATOS)).userId)).toEqual(LIMPIOS);
    expect(await leer((await e.registrar("Ana", false, DATOS)).userId)).toBeUndefined();
  });
  it("un dato mal formado no impide registrarse", async () => {
    const m = await e.registrar("Ana", true, { ...DATOS, dni: "12", fecha_nacimiento: "2999-01-01", telefono: "abc" });
    expect(await leer(m.userId)).toEqual({ dni: null, fecha_nacimiento: null, telefono: null, domicilio: LIMPIOS.domicilio });
    expect(await leer((await e.registrar("Ana", true, { fecha_nacimiento: "cualquiera" })).userId)).toMatchObject({ fecha_nacimiento: null });
    expect(await e.filas("select 1 from solicitudes where user_id=$1", [m.userId])).toHaveLength(1);
  });
  it("la persona completa DNI y nacimiento una vez, y cambia su contacto cuando quiere", async () => {
    const a = await e.afiliado();
    await mios(a, DATOS);
    expect(await leer(a.userId)).toEqual(LIMPIOS);
    await expect(mios(a, { dni: "30999888" })).rejects.toThrow("dato_fijo");
    await expect(mios(a, { fecha_nacimiento: "1990-01-01" })).rejects.toThrow("dato_fijo");
    await mios(a, { telefono: "+54 343 4440000", domicilio: "Otra 456", email: "Nuevo@Ejemplo.test" });
    expect(await leer(a.userId)).toMatchObject({ dni: "30111222", telefono: "+543434440000", domicilio: "Otra 456" });
    expect((await e.filas("select email from afiliados where id=$1", [a.id]))[0].email).toBe("nuevo@ejemplo.test");
  });
  it("rechaza datos inválidos", async () => {
    const a = await e.afiliado();
    for (const [d, codigo] of [[{ dni: "123" }, "dni_invalido"], [{ telefono: "12" }, "telefono_invalido"], [{ fecha_nacimiento: "1983-02-31" }, "nacimiento_invalido"],
      [{ fecha_nacimiento: "2099-01-01" }, "nacimiento_invalido"], [{ domicilio: "" }, "domicilio_invalido"], [{ email: "x" }, "correo_invalido"]] as const) await expect(mios(a, d)).rejects.toThrow(codigo);
    await expect(mios(await e.registrar(), DATOS)).rejects.toThrow("afiliado_no_vinculado");
  });
  it("los ve la propia persona y quien administra fichas o solicitudes, nadie más", async () => {
    const a = await e.afiliado(), otro = await e.afiliado();
    await mios(a, DATOS);
    const ve = (q: any) => e.como(q.userId, `select 1 from datos_personales where user_id='${a.userId}'`);
    expect(await ve(a)).toHaveLength(1);
    expect(await ve(otro)).toHaveLength(0);
    expect(await ve(await admin(["noticias", "pagos", "cambios"]))).toHaveLength(0);
    for (const p of [["fichas"], ["solicitudes"], null]) expect(await ve(await admin(p))).toHaveLength(1);
    await expect(e.como(a.userId, "update datos_personales set dni='1111111'")).rejects.toThrow(/permission denied/);
    await expect(e.como(a.userId, `select cambiar_mis_datos('${otro.userId}', '{}')`)).rejects.toThrow(/permission denied/);
  });
  it("la administración los corrige con permiso de fichas y el historial no copia los valores", async () => {
    const a = await e.afiliado(), con = await admin(["fichas"]), sin = await admin(["solicitudes"]);
    await mios(a, DATOS);
    const editar = (q: any, datos: object) => administracion(q.ctx, { accion: "datos_personales", afiliado_id: a.id, datos });
    await expect(editar(sin, { dni: "30999888" })).rejects.toThrow("sin_permiso");
    await editar(con, { dni: "30999888" });
    expect((await leer(a.userId)).dni).toBe("30999888");
    const h = await e.filas("select antes, despues from cambios where tema='datos_personales' and afiliado_id=$1 order by id desc limit 1", [a.id]);
    expect(h).toEqual([{ antes: {}, despues: { campos: "DNI" } }]);
  });
});
