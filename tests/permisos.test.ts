import { beforeAll, describe, expect, it } from "vitest";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { miAfiliacion } from "../supabase/functions/mi-afiliacion/manejador.ts";
import { suscripcion } from "../supabase/functions/suscripcion/manejador.ts";
import { PERMISOS } from "../src/comun/permisos.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>;
let general: Awaited<ReturnType<typeof e.registrar>>;
const correo = async (id: string) => (await e.filas("select email from auth.users where id=$1", [id]))[0].email as string;
const hacer = (quien: any, accion: string, d: object = {}) => administracion(quien.ctx, { accion, ...d }) as Promise<any>;
const conPermisos = async (...permisos: string[]) => {
  const x = await e.registrar("Tesorería");
  await hacer(general, "nombrar_administrador", { email: await correo(x.userId), permisos });
  return x;
};
const categoria = async (d: object = {}) => {
  const datos = { nombre: `C${Math.random()}`, descripcion: "", importe_mensual: 1000, beneficios: [], activa: true, cobro_activo: true, ...d };
  return { id: (await hacer(general, "categoria", { datos })).id as string, datos };
};
beforeAll(async () => {
  e = await crearEntorno();
  general = await e.registrar("General");
  await e.rpc("hacer_administrador", { p_email: await correo(general.userId) });
}, 60_000);

/** Una acción válida por cada bloque. Se rearma cada vez para que nada quede ya hecho. */
async function acciones() {
  const a = await e.afiliado("Categoría 1"), [c] = await e.cuotas(a.id), n = await e.registrar(), k = await categoria();
  const vence = (await e.filas("select fecha_vencimiento::text as v from cuotas where id=$1", [c.id]))[0].v;
  const cuota = { cuota_id: c.id, importe: c.importe, fecha_vencimiento: vence, anulada: false };
  const uno = (await e.filas("select id from categorias where nombre='Categoría 1'"))[0].id;
  return [
    ["cuotas", "editar_cuota", { ...cuota, importe: 4000 }],
    ["cuotas", "editar_cuota", { ...cuota, importe: 4000, anulada: true }],
    ["cuotas", "agregar_cuota", { afiliado_id: a.id, anio: 2025, mes: 1 }],
    ["importes", "categoria", { categoria_id: k.id, datos: { ...k.datos, importe_mensual: 2000 } }],
    ["importes", "categoria", { categoria_id: k.id, datos: { ...k.datos, importe_mensual: 2000, cobro_activo: false } }],
    ["categorias", "quitar_categoria", { categoria_id: (await categoria()).id }],
    ["fichas", "actualizar", { afiliado_id: a.id, nombre: "Otra" }],
    ["vencimientos", "actualizar", { afiliado_id: a.id, dia_vencimiento: 20 }],
    ["solicitudes", "aprobar", { user_id: n.userId, nombre: "A", apellido: "B", categoria_id: uno, fecha_alta: "2026-10-05" }],
    ["reglas", "reglas", { datos: { dia_vencimiento: 10, dias_primera_cuota: 10, alta_cobra_hasta_dia: null, cambio_permitido: true, cambio_desde: 1, cambio_hasta: 10, cambio_rige: "mes_siguiente" } }],
    ["sorteos", "guardar_sorteo", { datos: { nombre: "X", grupos: [{ categoria_id: uno, participan: "todos", premios: ["A"] }] } }],
    ["noticias", "guardar_noticia", { datos: { titulo: "X", texto: "Y", instagram: "", publicada: true } }],
    ["noticias", "boton_noticias", { boton: "Ver", enlace: "" }],
  ] as [string, string, object][];
}

describe("permisos por bloques", () => {
  it("cada acción funciona con su permiso y falla con todos los demás", async () => {
    const claves = PERMISOS.map((p) => p.clave as string);
    for (const [permiso, accion, datos] of await acciones()) {
      const sin = await conPermisos(...claves.filter((p) => p !== permiso));
      await expect(hacer(sin, accion, datos), `${accion} sin ${permiso}`).rejects.toThrow("sin_permiso");
      await hacer(await conPermisos(permiso), accion, datos);
    }
  });
  it("la pantalla y la base conocen los mismos bloques", async () => {
    await conPermisos(...PERMISOS.map((p) => p.clave));
    await expect(conPermisos("general")).rejects.toThrow("datos_invalidos");
  });
  it("quien lleva el dinero ve todo lo de cuotas y registra pagos, pero no toca el resto", async () => {
    const t = await conPermisos("pagos", "vencimientos"), a = await e.afiliado("Categoría 1"), [c] = await e.cuotas(a.id);
    expect((await e.como(t.userId, "select seguimiento(2026) as r"))[0].r.length).toBeGreaterThan(0);
    expect((await e.como(t.userId, "select 1 from cuotas")).length).toBeGreaterThan(0);
    await hacer(t, "editar_cuota", { cuota_id: c.id, importe: c.importe, fecha_vencimiento: "2027-02-10", anulada: false });
    await hacer(t, "registrar_pago", { cuota_id: c.id, medio: "efectivo", fecha: "2026-12-01" });
    await hacer(t, "deshacer_pago", { pago_id: (await e.pagos(a.id))[0].id });
    expect(await e.como(t.userId, "select 1 from cambios")).toHaveLength(0);
    expect(await e.como(t.userId, "select 1 from solicitudes")).toHaveLength(1);
    expect(await e.como(t.userId, "select 1 from administradores")).toHaveLength(1);
    const sin = await conPermisos();
    await expect(hacer(sin, "registrar_pago", { cuota_id: c.id, medio: "efectivo", fecha: "2026-12-01" })).rejects.toThrow("sin_permiso");
  });
  it("cambiar el nombre exige categorias, y crear exige categorias e importes", async () => {
    const k = await categoria(), solo = await conPermisos("importes"), nombres = await conPermisos("categorias");
    await expect(hacer(solo, "categoria", { categoria_id: k.id, datos: { ...k.datos, nombre: "Otro" } })).rejects.toThrow("sin_permiso");
    await expect(hacer(nombres, "categoria", { categoria_id: k.id, impagas: true, datos: k.datos })).rejects.toThrow("sin_permiso");
    await expect(hacer(nombres, "categoria", { datos: { ...k.datos, nombre: "Nueva" } })).rejects.toThrow("sin_permiso");
    await hacer(nombres, "categoria", { categoria_id: k.id, datos: { ...k.datos, nombre: "Renombrada" } });
  });
  it("solo la administración general da permisos, y no se la puede quitar", async () => {
    const t = await conPermisos(...PERMISOS.map((p) => p.clave)), x = await e.registrar();
    await expect(hacer(t, "nombrar_administrador", { email: await correo(x.userId), permisos: [] })).rejects.toThrow("sin_permiso");
    await expect(hacer(t, "guardar_permisos", { user_id: t.userId, permisos: [] })).rejects.toThrow("sin_permiso");
    await expect(hacer(t, "quitar_administrador", { user_id: general.userId })).rejects.toThrow("sin_permiso");
    await expect(hacer(general, "quitar_administrador", { user_id: general.userId })).rejects.toThrow("administrador_general");
    await expect(hacer(general, "guardar_permisos", { user_id: general.userId, permisos: [] })).rejects.toThrow("administrador_general");
    await hacer(general, "guardar_permisos", { user_id: t.userId, permisos: ["cambios"] });
    await expect(hacer(t, "actualizar", { afiliado_id: x.userId, nombre: "X" })).rejects.toThrow("sin_permiso");
    expect((await e.como(t.userId, "select 1 from cambios")).length).toBeGreaterThan(0);
    await hacer(general, "quitar_administrador", { user_id: t.userId });
    await expect(e.como(t.userId, "select seguimiento(2026)")).rejects.toThrow("no_autorizado");
    await expect(hacer(general, "nombrar_administrador", { email: "nadie@ejemplo.test", permisos: [] })).rejects.toThrow("cuenta_inexistente");
  });
});

describe("cobro por categoría", () => {
  it("desactivado no emite; al activarlo emite el mes en curso", async () => {
    const k = await categoria({ cobro_activo: false });
    const nombre = (await e.filas("select nombre from categorias where id=$1", [k.id]))[0].nombre;
    const a = await e.afiliado(nombre);
    await e.rpc("mantenimiento_cuotas");
    expect(await e.cuotas(a.id)).toHaveLength(0);
    await expect(suscripcion(a.ctx, { accion: "crear", email: "p@ejemplo.test" })).rejects.toThrow("cobro_desactivado");
    await hacer(general, "categoria", { categoria_id: k.id, datos: { ...k.datos, cobro_activo: true, importe_mensual: 7000 } });
    expect((await e.cuotas(a.id)).map((c) => c.importe)).toEqual([7000]);
  });
  it("no elimina una categoría usada", async () => {
    const [{ id }] = await e.filas("select id from categorias where nombre='Categoría 1'");
    await expect(hacer(general, "quitar_categoria", { categoria_id: id })).rejects.toThrow("categoria_en_uso");
  });
});

describe("foto de perfil", () => {
  it("cada persona sube y elige solo la suya; la administración la ve", async () => {
    const a = await e.afiliado(), b = await e.afiliado(), t = await conPermisos("pagos");
    const ruta = (id: string) => `${id}/${crypto.randomUUID()}.webp`, propia = ruta(a.userId), ajena = ruta(b.userId);
    const subir = (r: string) => `insert into storage.objects(bucket_id,name) values ('fotos','${r}')`;
    await e.como(a.userId, subir(propia));
    await expect(e.como(a.userId, subir(ajena))).rejects.toThrow(/row-level security/);
    await e.como(b.userId, subir(ajena));
    const foto = (quien: any, f: string | null) => miAfiliacion(quien.ctx, { accion: "cambiar_foto", foto: f });
    await foto(a, propia);
    await expect(foto(a, ajena)).rejects.toThrow("foto_invalida");
    await expect(foto(a, ruta(a.userId))).rejects.toThrow("foto_invalida");
    await expect(foto(a, propia.replace(".webp", ".jpg"))).rejects.toThrow("foto_invalida");
    await expect(foto(a, "https://otro.test/x.jpg")).rejects.toThrow("foto_invalida");
    expect(await e.como(a.userId, "select 1 from storage.objects")).toHaveLength(1);
    expect((await e.como(t.userId, "select 1 from storage.objects")).length).toBeGreaterThan(1);
    await expect(e.como(t.userId, subir(ruta(a.userId)))).rejects.toThrow(/row-level security/);
    await expect(hacer(t, "actualizar", { afiliado_id: a.id, foto: null })).rejects.toThrow("sin_permiso");
    await hacer(general, "actualizar", { afiliado_id: a.id, foto: null });
    expect((await e.filas("select foto from afiliados where id=$1", [a.id]))[0].foto).toBeNull();
  });
});

describe("quitar una ficha", () => {
  it("guarda copia, libera el último número y conserva el acceso", async () => {
    await e.db.query("insert into solicitudes(user_id,nombre,apellido,email,estado) select user_id,nombre,apellido,email,'aprobada' from afiliados on conflict do nothing");
    const a = await e.afiliado("Categoría 1"), [c] = await e.cuotas(a.id);
    const n = async (id: string) => (await e.filas("select numero_afiliado as n from afiliados where id=$1", [id]))[0]?.n;
    const numero = await n(a.id);
    await e.db.query("insert into pagos(cuota_id,afiliado_id,modalidad,importe) values ($1,$2,'manual',5000)", [c.id, a.id]);
    await hacer(general, "quitar_ficha", { afiliado_id: a.id });
    expect(await n(a.id)).toBeUndefined();
    const [{ antes }] = await e.filas("select antes from cambios where tema='ficha_quitada'");
    expect([antes.ficha.numero_afiliado, antes.cuotas.length, antes.pagos.length]).toEqual([numero, 1, 1]);
    expect(await n((await e.afiliado()).id)).toBe(numero);
  });
  it("no toca una ficha con pagos registrados", async () => {
    const a = await e.afiliado("Categoría 1"), [c] = await e.cuotas(a.id);
    await hacer(general, "registrar_pago", { cuota_id: c.id, medio: "efectivo", fecha: "2026-12-01" });
    await expect(hacer(general, "quitar_ficha", { afiliado_id: a.id })).rejects.toThrow("ficha_con_movimientos");
  });
});
