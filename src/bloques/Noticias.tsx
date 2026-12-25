import { type ReactNode, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fechaCorta, recortar } from "../comun/formato.ts";
import { Aviso } from "../componentes/Basicos.tsx";
import { Compartir } from "../componentes/Compartir.tsx";
import { BotonDonar } from "../componentes/Donar.tsx";
import { useCuenta } from "../datos/Datos.tsx";
import { sePuedeDonar } from "../servicios/donaciones.ts";
import { leerNoticia, leerNoticias } from "../servicios/secciones.ts";
import type { AjustesNoticias, Noticia } from "../tipos.ts";

export function CuerpoNoticia({ n, ajustes, corto, children }: { n: Noticia; ajustes: AjustesNoticias; corto?: boolean; children?: ReactNode }) {
  const enlace = n.instagram ?? ajustes.noticias_enlace, texto = corto ? recortar(n.texto) : n.texto;
  return <><p className="max-w-prose whitespace-pre-line wrap-anywhere">{texto}{texto !== n.texto && <> <Link to={`/social/${n.id}`} className="enlace whitespace-nowrap">Ver más…<span className="sr-only"> de {n.titulo}</span></Link></>}</p>
    {(enlace || children) && <div className="flex flex-wrap items-center gap-4">{children}{enlace && <a className={`boton ${children ? "boton-linea" : "boton-lleno"}`} href={enlace} target="_blank" rel="noopener noreferrer">{ajustes.noticias_boton}<span className="sr-only">: {n.titulo}</span></a>}</div>}</>;
}

function Publicacion({ n, ajustes, cobra, sola }: { n: Noticia; ajustes: AjustesNoticias; cobra: boolean; sola?: boolean }) {
  const ficha = useCuenta()?.ficha, Titulo = sola ? "h1" : "h2";
  return <article className="hoja" aria-labelledby={`n-${n.id}`}>
    <div className="hoja-dato flex items-center justify-between gap-3"><time dateTime={n.fecha_publicacion!}>{fechaCorta(n.fecha_publicacion!)}</time><Compartir ruta={`/social/${n.id}`} titulo={n.titulo} /></div>
    <Titulo id={`n-${n.id}`} className="titulo text-4xl wrap-anywhere sm:text-5xl">{sola ? n.titulo : <Link to={`/social/${n.id}`}>{n.titulo}</Link>}</Titulo>
    <CuerpoNoticia n={n} ajustes={ajustes} corto={!sola}>{n.donar && cobra && ficha && <BotonDonar n={n} />}</CuerpoNoticia></article>;
}

function useCobra() {
  const conCuenta = Boolean(useCuenta()), [cobra, setCobra] = useState(false);
  useEffect(() => { if (conCuenta) sePuedeDonar().then(setCobra, () => {}); }, [conCuenta]);
  return cobra;
}

export function Noticias() {
  const [d, setD] = useState<{ noticias: Noticia[]; ajustes: AjustesNoticias }>(), [fallo, setFallo] = useState(false), cobra = useCobra();
  useEffect(() => { leerNoticias().then(setD, () => setFallo(true)); }, []);
  return <>
    {fallo && <Aviso>No pudimos cargar las noticias. Revisá tu conexión y volvé a entrar.</Aviso>}
    {d?.noticias.length === 0 && <p>Todavía no hay noticias. Acá vas a ver lo que hace la peña.</p>}
    {d && <div className="grid gap-8">{d.noticias.map((n) => <Publicacion key={n.id} n={n} ajustes={d.ajustes} cobra={cobra} />)}</div>}
  </>;
}

/** Una publicación sola, con su propio enlace para compartir. */
export function PaginaNoticia() {
  return <PublicacionSola id={useParams().id ?? ""} volver />;
}

export function PublicacionSola({ id, volver }: { id: string; volver?: boolean }) {
  const cobra = useCobra();
  const [d, setD] = useState<{ noticia: Noticia | null; ajustes: AjustesNoticias }>(), [fallo, setFallo] = useState(false);
  useEffect(() => { setD(undefined); setFallo(false); leerNoticia(id).then(setD, () => setFallo(true)); }, [id]);
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
    {volver && <Link to="/social" className="enlace">Volver a Social</Link>}
    {fallo && <Aviso>No pudimos cargar la publicación. Revisá tu conexión y volvé a entrar.</Aviso>}
    {d && (d.noticia ? <Publicacion n={d.noticia} ajustes={d.ajustes} cobra={cobra} sola /> : <p>Esta publicación ya no está disponible.</p>)}
  </div>;
}
