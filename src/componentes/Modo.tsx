import { useState } from "react";

const raiz = document.documentElement;
const esClaro = () => raiz.dataset.modo === "claro";

/** Cambia entre oscuro y claro y lo recuerda en este dispositivo. index.html lo aplica al abrir. */
export function BotonModo() {
  const [claro, setClaro] = useState(esClaro);
  function cambiar() {
    if (claro) delete raiz.dataset.modo; else raiz.dataset.modo = "claro";
    try { localStorage.setItem("modo", claro ? "oscuro" : "claro"); } catch { /* sin almacenamiento, dura hasta cerrar */ }
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", claro ? "#22396b" : "#f9be3d");
    setClaro(!claro);
  }
  return <button type="button" className="icono" onClick={cambiar} aria-label={claro ? "Pasar a modo oscuro" : "Pasar a modo claro"} title={claro ? "Modo oscuro" : "Modo claro"}>
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      {claro ? <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" strokeLinejoin="round" />
        : <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>}</svg></button>;
}
