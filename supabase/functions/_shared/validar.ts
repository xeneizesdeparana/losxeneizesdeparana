// Validaciones de lo que llega del navegador. Las reglas de negocio las decide la base.
import { ErrorNegocio } from "./tipos.ts";

export const uuid = (v: unknown) => {
  if (typeof v !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)) throw new ErrorNegocio("datos_invalidos", 400);
  return v;
};
export const fecha = (v: unknown) => {
  if (typeof v !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(v)
    || Number.isNaN(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v) throw new ErrorNegocio("fecha_invalida", 400);
  return v;
};
/** "2027-04-12T22:00", en hora argentina. */
export const diaHora = (v: unknown) => {
  const [dia, hora = ""] = String(v ?? "").split("T");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new ErrorNegocio("fecha_invalida", 400);
  return `${fecha(dia)}T${hora}:00-03:00`;
};
export const entero = (v: unknown, desde: number, hasta: number) => {
  const n = v === "" || v === null ? NaN : Number(v);
  if (!Number.isInteger(n) || n < desde || n > hasta) throw new ErrorNegocio("numero_invalido", 400);
  return n;
};
export const importe = (v: unknown) => {
  const n = Math.round(Number(v) * 100) / 100;
  if (!(n > 0 && n < 100_000_000)) throw new ErrorNegocio("importe_invalido", 400);
  return n;
};
/** null quita la foto. Que el archivo exista y sea de esa persona lo verifica la base. */
export const rutaFoto = (v: unknown) => {
  if (v === null) return null;
  if (typeof v !== "string" || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(v)) throw new ErrorNegocio("foto_invalida", 400);
  return v;
};
/** Logos y fotos de difusión. Que el archivo exista lo verifica la base. */
export const rutaImagen = (carpeta: "beneficios" | "carrusel", v: unknown) => {
  if (typeof v !== "string" || !new RegExp(`^${carpeta}/[0-9a-f-]{36}\\.webp$`).test(v)) throw new ErrorNegocio("foto_invalida", 400);
  return v;
};

/** Deja solo la dirección de Instagram, sin los datos que agrega al compartir. Vacío si no hay enlace. */
export function enlaceInstagram(v: unknown): string {
  const t = String(v ?? "").trim();
  if (!t) return "";
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    if (/^https?:$/.test(u.protocol) && /^((www|m)\.)?instagram\.com$/.test(u.hostname) && u.pathname.length > 1) return `https://www.instagram.com${u.pathname}`;
  } catch { /* no es una dirección */ }
  throw new ErrorNegocio("enlace_invalido", 400);
}

const REDES = {
  facebook: /^((www|m|web|es-la)\.)?(facebook|fb)\.com$/,
  tiktok: /^((www|m|vm|vt)\.)?tiktok\.com$/,
  instagram: /^((www|m)\.)?instagram\.com$/,
};
/** Enlace a la cuenta de la peña en una red, sin los datos que se agregan al compartir. Vacío si no hay. */
export function enlaceRed(red: keyof typeof REDES, v: unknown): string {
  const t = String(v ?? "").trim();
  if (!t) return "";
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    if (/^https?:$/.test(u.protocol) && REDES[red].test(u.hostname) && u.pathname.length > 1) {
      // Los enlaces cortos de TikTok solo existen en su propia dirección, y los perfiles sin nombre de Facebook van por número.
      const corto = red === "tiktok" && /^v[mt]\./.exec(u.hostname)?.[0];
      const id = red === "facebook" && u.pathname === "/profile.php" ? u.searchParams.get("id") ?? "" : null;
      if (id === null || /^\d+$/.test(id)) return `https://${corto || "www."}${red}.com${u.pathname}${id ? `?id=${id}` : ""}`;
    }
  } catch { /* no es una dirección */ }
  throw new ErrorNegocio(`red_${red}`, 400);
}

/** Solo los campos presentes y con valor. El formato fino lo controla la base. */
export function personales(v: unknown): Record<string, string> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new ErrorNegocio("datos_invalidos", 400);
  const d = v as Record<string, unknown>, r: Record<string, string> = {};
  const formas: [string, string, RegExp, string][] = [
    ["dni", "[^0-9]", /^\d{7,8}$/, "dni_invalido"], ["telefono", "[^0-9+]", /^\+?\d{6,15}$/, "telefono_invalido"],
    ["fecha_nacimiento", "", /^(19|20)\d{2}-\d{2}-\d{2}$/, "nacimiento_invalido"], ["domicilio", "", /^.{3,160}$/, "domicilio_invalido"],
    ["email", "", /^(?=.{1,128}$)[^\s@]+@[^\s@]+\.[^\s@]+$/, "correo_invalido"],
  ];
  for (const [campo, quitar, forma, codigo] of formas) {
    if (!(campo in d)) continue;
    const t = String(d[campo] ?? "").trim(), limpio = quitar ? t.replace(new RegExp(quitar, "g"), "") : t;
    if (!forma.test(limpio) || (campo === "fecha_nacimiento" && (Number.isNaN(Date.parse(limpio)) || new Date(limpio).toISOString().slice(0, 10) !== limpio))) throw new ErrorNegocio(codigo, 400);
    r[campo] = limpio;
  }
  return r;
}
