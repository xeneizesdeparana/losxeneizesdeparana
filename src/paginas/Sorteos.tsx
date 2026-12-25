import { useEffect, useState } from "react";
import { fechaCorta } from "../comun/formato.ts";
import { Aviso } from "../componentes/Basicos.tsx";
import { Ganadores } from "../componentes/Ganadores.tsx";
import { useCuenta } from "../datos/Datos.tsx";
import { leerSorteos } from "../servicios/secciones.ts";
import type { Sorteo } from "../tipos.ts";

export function Sorteos() {
  const { ficha } = useCuenta(), [lista, setLista] = useState<Sorteo[]>(), [fallo, setFallo] = useState(false);
  useEffect(() => { leerSorteos().then(setLista, () => setFallo(true)); }, []);
  return <div className="max-w-3xl">
    <h1 className="titulo mb-6 text-4xl sm:text-5xl">Sorteos</h1>
    {fallo && <Aviso>No pudimos cargar los sorteos. Revisá tu conexión y volvé a entrar.</Aviso>}
    {lista?.length === 0 && <p>Todavía no hay sorteos publicados. Cuando se haga uno, acá vas a ver quiénes ganaron.</p>}
    {lista && <div className="grid gap-8">{lista.map((s, i) => <article key={s.id} className="hoja" aria-labelledby={`s-${s.id}`}>
      <header><h2 id={`s-${s.id}`} className="titulo text-2xl wrap-anywhere sm:text-3xl">{s.nombre}</h2>
        <p className="mt-1">Se sorteó el {fechaCorta(s.fecha_sorteo!)}</p></header>
      {s.detalle && <p className="whitespace-pre-line wrap-anywhere">{s.detalle}</p>}
      <Ganadores lista={s.sorteo_ganadores} girar={i === 0} propio={ficha?.afiliado.id} /></article>)}</div>}
  </div>;
}
