import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { leerCarrusel } from "../servicios/beneficios.ts";
import { urlImagen } from "../servicios/imagenes.ts";
import type { FotoCarrusel } from "../tipos.ts";

const Control = ({ nombre, alTocar, children }: { nombre: string; alTocar: () => void; children: ReactNode }) =>
  <button type="button" className="icono" aria-label={nombre} title={nombre} onClick={alTocar}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg></button>;

/** Pasa solo hasta que alguien lo toca. Cualquier foto lleva a Social. */
export function Carrusel() {
  const [fotos, setFotos] = useState<FotoCarrusel[]>([]), [actual, setActual] = useState(0);
  const [pasa, setPasa] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches), pista = useRef<HTMLUListElement>(null);
  // Hacia dónde va: permite tocar varias veces seguidas sin esperar a que termine de moverse.
  const meta = useRef(0), quieto = useRef(0);
  // Es un adorno: si no carga, queda el enlace a Social del encabezado.
  useEffect(() => { leerCarrusel().then(setFotos, () => {}); }, []);
  const ir = useCallback((i: number) => {
    meta.current = (i + fotos.length) % fotos.length;
    const p = pista.current!, foto = p.children[meta.current] as HTMLElement;
    p.scrollTo({ left: foto.offsetLeft, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [fotos.length]);
  useEffect(() => {
    if (!pasa || fotos.length < 2) return;
    const reloj = setTimeout(() => ir(meta.current + 1), 4500);
    return () => clearTimeout(reloj);
  }, [pasa, actual, fotos.length, ir]);
  function alMover() {
    const p = pista.current!, lejos = [...p.children].map((c) => Math.abs((c as HTMLElement).offsetLeft - p.scrollLeft));
    const i = p.scrollLeft + p.clientWidth >= p.scrollWidth - 4 ? fotos.length - 1 : lejos.indexOf(Math.min(...lejos));
    setActual(i);
    clearTimeout(quieto.current);
    quieto.current = window.setTimeout(() => { meta.current = i; }, 200);
  }
  const mano = (i: number) => { setPasa(false); ir(i); };
  return fotos.length > 0 && <div role="group" aria-label="Fotos de la peña" className="min-w-0">
      <ul ref={pista} className="carrusel" onScroll={alMover} onPointerDown={() => setPasa(false)} onFocus={() => setPasa(false)}>
        {fotos.map((f, i) => <li key={f.foto + i}><Link to="/social" draggable={false} aria-label={`Ir a Social${f.texto ? `: ${f.texto}` : ""}`}>
          <img src={urlImagen(f.foto)} alt="" loading={i > 1 ? "lazy" : undefined} draggable={false} />{f.texto && <span className="titulo">{f.texto}</span>}</Link></li>)}</ul>
      {fotos.length > 1 && <div className="mt-2 flex items-center justify-end">
        <p className="mr-auto tabular-nums">{actual + 1} de {fotos.length}</p>
        <Control nombre={pasa ? "Pausar" : "Pasar solas"} alTocar={() => setPasa(!pasa)}>{pasa ? <path d="M9 6v12M15 6v12" /> : <path d="M8 5.5v13l11-6.5z" />}</Control>
        <Control nombre="Foto anterior" alTocar={() => mano(meta.current - 1)}><path d="m15 5-7 7 7 7" /></Control>
        <Control nombre="Foto siguiente" alTocar={() => mano(meta.current + 1)}><path d="m9 5 7 7-7 7" /></Control></div>}
    </div>;
}
