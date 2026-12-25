import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { leerCarrusel } from "../servicios/beneficios.ts";
import { urlImagen } from "../servicios/imagenes.ts";
import type { FotoCarrusel } from "../tipos.ts";

const Control = ({ nombre, alTocar, children }: { nombre: string; alTocar: () => void; children: ReactNode }) =>
  <button type="button" className="icono" aria-label={nombre} title={nombre} onClick={alTocar}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg></button>;

const calmo = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Gira sin fin: la lista se dibuja tres veces y, cuando queda quieta fuera de la copia
 * del medio, salta a la misma foto de esa copia. El salto no se nota. Pasa sola hasta
 * que alguien la toca, y cualquier foto lleva a Social.
 */
export function Carrusel() {
  const [fotos, setFotos] = useState<FotoCarrusel[]>([]), [actual, setActual] = useState(0), [pasa, setPasa] = useState(() => !calmo()), [cerca, setCerca] = useState(false);
  const pista = useRef<HTMLUListElement>(null), n = fotos.length, copias = n > 1 ? [0, 1, 2] : [0];
  // Hacia dónde va, contando las copias: permite tocar varias veces seguidas sin esperar.
  const meta = useRef(0), quieto = useRef(0), dedo = useRef(false);
  // Solo si lo movió la persona se toma la foto que quedó a la vista; si no, manda la meta.
  const aMano = useRef(false);
  // Es un adorno: si no carga, queda el enlace a Social del encabezado.
  useEffect(() => { leerCarrusel().then(setFotos, () => {}); }, []);

  const mover = useCallback((i: number, suave: boolean) => {
    const p = pista.current!, foto = p.children[i] as HTMLElement;
    meta.current = i;
    p.scrollTo({ left: foto.offsetLeft - (p.clientWidth - foto.offsetWidth) / 2, behavior: suave && !calmo() ? "smooth" : "instant" });
  }, []);
  /** Lleva a la copia del medio sin que cambie lo que se ve. */
  const centrar = useCallback(() => { if (n > 1 && (meta.current < n || meta.current >= 2 * n)) mover(n + (meta.current % n), false); }, [n, mover]);
  const pasar = useCallback((cuantas: number) => {
    const p = pista.current!, vuelta = Math.floor(meta.current / n) - 1;
    aMano.current = false;
    if (vuelta) {
      // Se corre una vuelta justa, aunque venga en movimiento: no se nota.
      const paso = (p.children[1] as HTMLElement).offsetLeft - (p.children[0] as HTMLElement).offsetLeft;
      meta.current -= vuelta * n;
      p.scrollTo({ left: p.scrollLeft - vuelta * n * paso, behavior: "instant" });
    }
    mover(meta.current + cuantas, true);
  }, [n, mover]);

  useLayoutEffect(() => { if (n > 1) mover(n, false); }, [n, mover]);
  useEffect(() => {
    // Las fotos se bajan recién al acercarse, y todas juntas: así no parpadean al saltar.
    if (n === 0) return;
    const mirar = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setCerca(true); mirar.disconnect(); } }, { rootMargin: "600px" });
    mirar.observe(pista.current!);
    return () => { mirar.disconnect(); clearTimeout(quieto.current); };
  }, [n]);
  useEffect(() => {
    if (!pasa || n < 2) return;
    const reloj = setTimeout(() => pasar(1), 4500);
    return () => clearTimeout(reloj);
  }, [pasa, actual, n, pasar]);

  function aLaVista() {
    const p = pista.current!, medio = p.scrollLeft + p.clientWidth / 2;
    const lejos = [...p.children].map((c) => Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).offsetWidth / 2 - medio));
    return lejos.indexOf(Math.min(...lejos));
  }
  function alMover() {
    setActual(aLaVista() % n);
    clearTimeout(quieto.current);
    quieto.current = window.setTimeout(() => {
      // Con el dedo apoyado no se salta: cortaría el movimiento.
      if (dedo.current) return;
      if (aMano.current) meta.current = aLaVista();
      centrar();
    }, 250);
  }
  const tomar = () => { aMano.current = true; setPasa(false); };
  const mano = (cuantas: number) => { setPasa(false); pasar(cuantas); };
  return n > 0 && <div role="group" aria-label="Fotos de la peña" className="min-w-0">
    <ul ref={pista} className="carrusel" data-una={n === 1 || undefined} onScroll={alMover} onPointerDown={tomar} onWheel={(e) => { if (e.deltaX) tomar(); }} onFocus={() => setPasa(false)}
      onTouchStart={() => { dedo.current = true; }} onTouchEnd={() => { dedo.current = false; alMover(); }} onTouchCancel={() => { dedo.current = false; alMover(); }}>
      {copias.flatMap((c) => fotos.map((f, i) => {
        const repetida = n > 1 && c !== 1;
        return <li key={`${c}-${i}`} data-actual={i === actual || undefined} aria-hidden={repetida || undefined}><Link to="/social" draggable={false} tabIndex={repetida ? -1 : undefined} aria-label={`Ir a Social${f.texto ? `: ${f.texto}` : ""}`}>
          <img src={cerca ? urlImagen(f.foto) : undefined} alt="" draggable={false} />{f.texto && <span className="titulo">{f.texto}</span>}</Link></li>;
      }))}</ul>
    {n > 1 && <div className="mt-2 flex items-center justify-end">
      <p className="mr-auto tabular-nums">{actual + 1} de {n}</p>
      <Control nombre={pasa ? "Pausar" : "Pasar solas"} alTocar={() => setPasa(!pasa)}>{pasa ? <path d="M9 6v12M15 6v12" /> : <path d="M8 5.5v13l11-6.5z" />}</Control>
      <Control nombre="Foto anterior" alTocar={() => mano(-1)}><path d="m15 5-7 7 7 7" /></Control>
      <Control nombre="Foto siguiente" alTocar={() => mano(1)}><path d="m9 5 7 7-7 7" /></Control></div>}
  </div>;
}
