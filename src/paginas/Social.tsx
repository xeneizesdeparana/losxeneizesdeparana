import { useEffect, useState } from "react";
import { fechaCorta } from "../comun/formato.ts";
import { Aviso } from "../componentes/Basicos.tsx";
import { leerNoticias } from "../servicios/secciones.ts";
import type { AjustesNoticias, Noticia } from "../tipos.ts";

export function CuerpoNoticia({ n, ajustes }: { n: Noticia; ajustes: AjustesNoticias }) {
  const enlace = n.instagram ?? ajustes.noticias_enlace;
  return <><p className="max-w-prose whitespace-pre-line wrap-anywhere">{n.texto}</p>
    {enlace && <a className="boton boton-lleno justify-self-start" href={enlace} target="_blank" rel="noopener noreferrer">{ajustes.noticias_boton}<span className="sr-only">: {n.titulo}</span></a>}</>;
}

export function Social() {
  const [d, setD] = useState<{ noticias: Noticia[]; ajustes: AjustesNoticias }>(), [fallo, setFallo] = useState(false);
  useEffect(() => { leerNoticias().then(setD, () => setFallo(true)); }, []);
  return <div className="max-w-3xl">
    <h1 className="titulo mb-6 text-4xl sm:text-5xl">Social</h1>
    {fallo && <Aviso>No pudimos cargar las noticias. Revisá tu conexión y volvé a entrar.</Aviso>}
    {d?.noticias.length === 0 && <p>Todavía no hay noticias. Acá vas a ver lo que hace la peña.</p>}
    {d && <div className="grid gap-8">{d.noticias.map((n) => <article key={n.id} className="hoja" aria-labelledby={`n-${n.id}`}>
      <header><h2 id={`n-${n.id}`} className="titulo text-2xl wrap-anywhere sm:text-3xl">{n.titulo}</h2>
        <time className="mt-1 block" dateTime={n.fecha_publicacion!}>{fechaCorta(n.fecha_publicacion!)}</time></header>
      <CuerpoNoticia n={n} ajustes={d.ajustes} /></article>)}</div>}
  </div>;
}
