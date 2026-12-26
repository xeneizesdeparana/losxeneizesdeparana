import { useSyncExternalStore } from "react";

const raiz = document.documentElement;
const AZUL = "#22396b", ORO = "#f9be3d", BLANCO = "#ffffff";
/**
 * En el orden en que van pasando. "barra" es el color de la barra del teléfono, que
 * index.html también aplica al abrir: si se cambia acá, se cambia allá.
 * "camiseta" son la tela y las franjas del ícono, de arriba hacia abajo.
 */
const MODOS = [
  { id: "oscuro", nombre: "azul y amarillo", barra: AZUL, camiseta: [AZUL, ORO, ORO] },
  { id: "claro", nombre: "amarillo y azul", barra: ORO, camiseta: [ORO, AZUL, AZUL] },
  { id: "blanco", nombre: "blanco y amarillo", barra: BLANCO, camiseta: [BLANCO, ORO, ORO] },
  { id: "tricolor", nombre: "blanco, azul y amarillo", barra: AZUL, camiseta: [BLANCO, AZUL, ORO] },
];
const CONTORNO = "M8.5 3 2.5 6.2l1.8 4.6 2.7-.9V21h10V9.9l2.7.9 1.8-4.6L15.5 3a3.6 3.6 0 0 1-7 0Z";

const oyentes = new Set<() => void>();
const actual = () => Math.max(0, MODOS.findIndex((m) => m.id === raiz.dataset.modo));
const siguiente = () => MODOS[(actual() + 1) % MODOS.length];

/** Los cuatro temas en el orden en que van a pasar; el último es el que está puesto. */
export const proximosModos = () => MODOS.map((_, i) => MODOS[(actual() + 1 + i) % MODOS.length]);

/** Pone un tema. Con "recordar" queda elegido en este dispositivo. */
export function ponerModo({ id, barra }: (typeof MODOS)[number], recordar: boolean) {
  if (id === MODOS[0].id) delete raiz.dataset.modo; else raiz.dataset.modo = id;
  if (recordar) try { localStorage.setItem("modo", id); } catch { /* sin almacenamiento, dura hasta cerrar */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", barra);
  oyentes.forEach((avisar) => avisar());
}
/** El tema al que se pasa con el próximo toque. */
const useSiguienteModo = () => useSyncExternalStore((avisar) => { oyentes.add(avisar); return () => { oyentes.delete(avisar); }; }, siguiente);

export function Camiseta({ colores: [tela, arriba, abajo], className }: { colores: readonly string[]; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" width="28" height="28" aria-hidden>
    <path d={CONTORNO} fill={tela} /><path d="M7 11.5h10v3H7z" fill={arriba} /><path d="M7 14.5h10v3H7z" fill={abajo} />
    <path d={CONTORNO} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>;
}

/** Cada toque pasa al tema siguiente. La camiseta muestra cuál viene. */
export function BotonModo() {
  const { id, nombre, camiseta } = useSiguienteModo();
  return <button type="button" className="icono" data-camiseta onClick={() => ponerModo(siguiente(), true)} aria-label={`Cambiar colores a ${nombre}`} title={`Cambiar a ${nombre}`}>
    <Camiseta key={id} colores={camiseta} className="camiseta" /></button>;
}
