import { useState } from "react";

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
const CAMISETA = "M8.5 3 2.5 6.2l1.8 4.6 2.7-.9V21h10V9.9l2.7.9 1.8-4.6L15.5 3a3.6 3.6 0 0 1-7 0Z";

/** Cada toque pasa al tema siguiente y lo recuerda en este dispositivo. La camiseta muestra cuál viene. */
export function BotonModo() {
  const [actual, setActual] = useState(() => Math.max(0, MODOS.findIndex((m) => m.id === raiz.dataset.modo)));
  const siguiente = (actual + 1) % MODOS.length, { id, nombre, barra, camiseta: [tela, arriba, abajo] } = MODOS[siguiente];
  function cambiar() {
    if (siguiente === 0) delete raiz.dataset.modo; else raiz.dataset.modo = id;
    try { localStorage.setItem("modo", id); } catch { /* sin almacenamiento, dura hasta cerrar */ }
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", barra);
    setActual(siguiente);
  }
  return <button type="button" className="icono" onClick={cambiar} aria-label={`Cambiar colores a ${nombre}`} title={`Cambiar a ${nombre}`}>
    <svg key={id} className="camiseta" viewBox="0 0 24 24" width="28" height="28" aria-hidden>
      <path d={CAMISETA} fill={tela} /><path d="M7 11.5h10v3H7z" fill={arriba} /><path d="M7 14.5h10v3H7z" fill={abajo} />
      <path d={CAMISETA} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg></button>;
}
