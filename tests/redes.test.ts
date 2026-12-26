import { beforeAll, expect, it } from "vitest";
import { administracion } from "../supabase/functions/administracion/manejador.ts";
import { enlaceRed } from "../supabase/functions/_shared/validar.ts";
import { crearEntorno } from "./apoyo.ts";

let e: Awaited<ReturnType<typeof crearEntorno>>, general: any, social: any, otro: any;
const hacer = (quien: any, d: object) => administracion(quien.ctx, { accion: "redes", ...d }) as Promise<any>;
const ver = async () => e.db.transaction(async (tx) => { await tx.exec("set local role anon"); return (await tx.query<any>("select public.ver_estado_app() as r")).rows[0].r.redes; });
const correo = async (id: string) => (await e.filas("select email from auth.users where id=$1", [id]))[0].email;

beforeAll(async () => {
  e = await crearEntorno();
  general = await e.registrar("General"); social = await e.registrar("Social"); otro = await e.registrar("Otra");
  await e.rpc("hacer_administrador", { p_email: await correo(general.userId) });
  for (const [x, permisos] of [[social, ["noticias"]], [otro, ["reglas"]]] as const) await administracion(general.ctx, { accion: "nombrar_administrador", email: await correo(x.userId), permisos });
}, 60_000);

it("se ven sin cuenta, las cambia quien lleva Social y una vacía desaparece", async () => {
  expect(await ver()).toMatchObject({ titulo: "¿Nos seguís en las redes?", facebook: expect.any(String), tiktok: expect.any(String), instagram: expect.any(String) });
  const d = { titulo: " Seguinos ", facebook: "facebook.com/ejemplo?ref=x", tiktok: "", instagram: "https://instagram.com/ejemplo?igsh=1" };
  await expect(hacer(otro, d)).rejects.toThrow("sin_permiso");
  await hacer(social, d);
  const esperado = { titulo: "Seguinos", facebook: "https://www.facebook.com/ejemplo", tiktok: null, instagram: "https://www.instagram.com/ejemplo" };
  expect(await ver()).toEqual(esperado);
  await hacer(social, d); // igual que antes: no se anota de nuevo
  expect(await e.filas("select 1 from cambios where tema='redes'")).toHaveLength(1);
  await expect(hacer(social, { ...d, titulo: " " })).rejects.toThrow("datos_invalidos");
  await expect(hacer(social, { ...d, tiktok: "https://www.instagram.com/ejemplo" })).rejects.toThrow("red_tiktok");
  expect(await ver()).toEqual(esperado);
});

it("cada enlace tiene que ser de su red", () => {
  expect(enlaceRed("facebook", "https://m.facebook.com/profile.php?id=123&ref=x")).toBe("https://www.facebook.com/profile.php?id=123");
  expect(enlaceRed("tiktok", "https://vm.tiktok.com/ZMabc/")).toBe("https://vm.tiktok.com/ZMabc/");
  expect(enlaceRed("tiktok", "tiktok.com/@ejemplo?lang=es")).toBe("https://www.tiktok.com/@ejemplo");
  for (const malo of ["javascript:alert(1)", "https://facebook.com.otro.test/x", "https://yo@otro.test/", "https://www.facebook.com/", "https://www.facebook.com/profile.php", "hola"]) expect(() => enlaceRed("facebook", malo), malo).toThrow("red_facebook");
});
