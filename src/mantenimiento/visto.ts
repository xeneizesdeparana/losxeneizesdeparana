/** Qué aviso cerró cada cuenta y cuándo, en este dispositivo. */
interface Visto { id: string; cuando: number }
const clave = (cuenta: string) => `aviso-visto:${cuenta}`;
/** Lo cerrado desde que se entró. Alcanza también si el navegador no deja guardar. */
const ahora = new Map<string, Visto>();

function leer(cuenta: string): Visto | undefined {
  try { const v = JSON.parse(localStorage.getItem(clave(cuenta)) ?? "null"); if (v?.id) return v; } catch { /* vale lo de esta visita */ }
  return ahora.get(cuenta);
}
export function anotarVisto(cuenta: string, id: string, cuando = Date.now()) {
  ahora.set(cuenta, { id, cuando });
  try { localStorage.setItem(clave(cuenta), JSON.stringify({ id, cuando })); } catch { /* vale lo de esta visita */ }
}
/** Al salir de la cuenta, volver a ingresar cuenta como entrar otra vez. */
export const olvidarVisita = () => ahora.clear();

/** "cada": null = una sola vez, 0 = cada vez que entra, n = cada n horas. */
export function tocaMostrar(cuenta: string, aviso: { id: string; cada_horas: number | null }, t = Date.now()) {
  if (aviso.cada_horas === 0) return ahora.get(cuenta)?.id !== aviso.id;
  const v = leer(cuenta);
  if (v?.id !== aviso.id) return true;
  return aviso.cada_horas !== null && t - v.cuando >= aviso.cada_horas * 3_600_000;
}
