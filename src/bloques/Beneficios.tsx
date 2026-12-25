import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Aviso } from "../componentes/Basicos.tsx";
import { useDatos } from "../datos/Datos.tsx";
import { leerBeneficios } from "../servicios/beneficios.ts";
import { urlImagen } from "../servicios/imagenes.ts";
import type { Beneficio, Negocio } from "../tipos.ts";

/** Entrada a la sección, para Inicio. */
export function InvitacionBeneficios() {
  return <><p className="titulo -mt-3 max-w-xl text-3xl text-acento">Conocé un poco más de los beneficios de tu categoría</p>
    <Link to="/beneficios" className="boton boton-lleno sm:justify-self-end!">Ver beneficios</Link></>;
}

export function ListaNegocios({ negocios }: { negocios: Negocio[] }) {
  return <ul className="vales">{negocios.map((n, i) => <li key={i} className="vale">
    <span className="vale-logo">{n.logo ? <img src={urlImagen(n.logo)} alt="" loading="lazy" /> : <span className="titulo" aria-hidden>{n.nombre[0]}</span>}</span>
    <div className="min-w-0 py-3"><p className="text-lg leading-tight font-semibold wrap-anywhere">{n.nombre}</p>{n.direccion && <p className="mt-1 text-[.95rem] leading-snug wrap-anywhere text-suave">{n.direccion}</p>}</div>
    {n.descuento && <p className={`vale-descuento titulo ${n.descuento.length > 5 ? "text-xl" : "text-4xl"}`}>{n.descuento}</p>}</li>)}</ul>;
}

export function Beneficios() {
  const categoria = useDatos().afiliado.categoria_id;
  const [lista, setLista] = useState<Beneficio[]>(), [fallo, setFallo] = useState(false);
  useEffect(() => { leerBeneficios(false, categoria).then(setLista, () => setFallo(true)); }, [categoria]);
  return <>
    {fallo && <Aviso>No pudimos cargar los beneficios. Revisá tu conexión y volvé a entrar.</Aviso>}
    {lista?.length === 0 && <p>Todavía no hay descuentos cargados para tu categoría.</p>}
    {lista && <div className="grid gap-10">{lista.map((b) => <section key={b.id} className="grid gap-4" aria-labelledby={`be-${b.id}`}>
      <h2 id={`be-${b.id}`} className="titulo text-4xl text-acento wrap-anywhere">{b.titulo}</h2>
      {b.detalle && <p className="max-w-prose whitespace-pre-line wrap-anywhere">{b.detalle}</p>}
      <ListaNegocios negocios={b.negocios} /></section>)}</div>}
  </>;
}
