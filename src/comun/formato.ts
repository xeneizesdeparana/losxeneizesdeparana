const ZONA = "America/Argentina/Buenos_Aires";
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const periodo = (mes: number, anio: number) => `${MESES[mes - 1]} ${anio}`;
export const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const conCentavos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const sinCentavos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
export const pesos = (n: number) => (Number.isInteger(Number(n)) ? sinCentavos : conCentavos).format(n);

const larga = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", timeZone: ZONA });
const corta = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: ZONA });
/** Las fechas sin hora ("2026-12-10") se leen al mediodía para que no cambien de día. */
const leer = (f: string) => new Date(f.length === 10 ? `${f}T12:00:00-03:00` : f);
export const fechaLarga = (f: string) => larga.format(leer(f));
export const fechaCorta = (f: string) => corta.format(leer(f));
const conDia = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: ZONA });
/** "lunes 12 de abril de 2027" */
export const fechaConDia = (f: string) => conDia.format(leer(f)).replace(",", "");
const local = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONA });
/** Día y hora de Argentina: "2027-04-12T22:00" */
export function diaHora(f: string | Date) {
  const p = Object.fromEntries(local.formatToParts(new Date(f)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
/** "12/04/2027 a las 22:00" */
export const fechaHora = (f: string | Date) => { const [d, h] = diaHora(f).split("T"); return `${fechaCorta(d)} a las ${h}`; };
/** Número de socio con cuatro cifras como mínimo. */
export const numeroSocio = (n: number) => String(n).padStart(4, "0");
export function hoy() {
  const [anio, mes, dia] = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date()).split("-").map(Number);
  return { anio, mes, dia, iso: `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}` };
}
export const AFILIACION = { activo: "Activa", suspendido: "Suspendida", baja: "Dada de baja" };
/** Corta un texto largo en una palabra entera. Los cortos vuelven iguales. */
export function recortar(t: string, letras = 220, renglones = 5) {
  const partes = t.split("\n");
  const c = partes.length > renglones ? partes.slice(0, renglones).join("\n") : t;
  // El margen evita un "ver más" que solo muestre un par de palabras.
  if (c.length <= letras + 40) return c === t ? t : c.trimEnd();
  return c.slice(0, letras).replace(/\s+\S*$/, "").replace(/[\s.,;:]+$/, "");
}
