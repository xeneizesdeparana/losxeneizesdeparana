import { useEffect, useState } from "react";
import { numeroSocio } from "../comun/formato.ts";
import type { Ganador } from "../tipos.ts";

const quieto = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Número que gira como un bolillero y se detiene a los "demora" milisegundos. */
function Bolilla({ n, demora }: { n: number; demora: number }) {
  const final = numeroSocio(n), [texto, setTexto] = useState(final);
  useEffect(() => {
    if (!demora) return setTexto(final);
    const fin = performance.now() + demora;
    const reloj = setInterval(() => {
      const falta = fin - performance.now();
      if (falta <= 0) clearInterval(reloj);
      // Las cifras se van frenando de izquierda a derecha.
      const fijas = falta <= 0 ? final.length : Math.max(0, final.length - Math.ceil(falta / 160));
      setTexto([...final].map((c, i) => (i < fijas ? c : String(Math.floor(Math.random() * 10)))).join(""));
    }, 55);
    return () => clearInterval(reloj);
  }, [final, demora]);
  return <span className="bolilla titulo"><span aria-hidden>{texto}</span><span className="sr-only">Número {final}</span></span>;
}

/** Ganadores agrupados por categoría. "propio" es la ficha de quien mira. "conteo" dice entre cuántos se sorteó: solo para el panel. */
export function Ganadores({ lista, girar = false, propio, conteo = false }: { lista: Ganador[]; girar?: boolean; propio?: string; conteo?: boolean }) {
  const mover = girar && !quieto();
  const categorias = [...new Set(lista.map((g) => g.categoria))];
  // Con muchos ganadores se acorta el paso para que todo termine en unos cinco segundos.
  const paso = Math.min(450, 4200 / Math.max(1, lista.length));
  return <div className="grid gap-7">{categorias.map((c) => {
    const suyos = lista.filter((g) => g.categoria === c);
    return <section key={c} aria-label={c}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h3 className="text-lg font-bold">{c}</h3>
        {conteo && <span className="text-[.95rem]">Entre {suyos[0].participantes} {suyos[0].participantes === 1 ? "afiliado" : "afiliados"}</span>}</div>
      <ul className="mt-2">{suyos.map((g) => {
        const demora = mover ? 700 + lista.indexOf(g) * paso : 0, mio = Boolean(propio) && g.afiliado_id === propio;
        return <li key={g.orden} className={`ganador ${mio ? "ganador-mio" : ""}`}>
          {g.numero_afiliado === null ? <span className="bolilla bolilla-vacia" aria-hidden /> : <Bolilla n={g.numero_afiliado} demora={demora} />}
          <div className="ganador-datos min-w-0 wrap-anywhere" data-girar={mover || undefined} style={mover ? { animationDelay: `${demora}ms` } : undefined}>
            {g.numero_afiliado === null ? <strong>Vacante</strong> : <strong className="text-lg leading-tight">{g.nombre} {g.apellido}</strong>}
            <span className="block">{g.premio}</span>{mio && <span className="mt-1 block font-bold">Ganaste este premio</span>}</div></li>;
      })}</ul></section>;
  })}</div>;
}
