import { useEffect, useState } from "react";
import { fechaCorta, numeroSocio, pesos } from "../../comun/formato.ts";
import { Aviso } from "../../componentes/Basicos.tsx";
import { leerDonaciones } from "../../servicios/donaciones.ts";
import type { Donacion, ResumenDonacion } from "../../tipos.ts";
import { Pestanas } from "./Pestanas.tsx";

const ESTADO: Partial<Record<Donacion["estado"], string>> = { aprobado: "Confirmada", en_proceso: "Acreditándose", observado: "Para revisar", reintegrado: "Devuelta", contracargo: "Desconocida por quien pagó" };

export function PanelDonaciones() {
  const [d, setD] = useState<{ donaciones: Donacion[]; resumen: ResumenDonacion[] }>(), [fallo, setFallo] = useState(false);
  useEffect(() => { leerDonaciones().then(setD, () => setFallo(true)); }, []);
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    {fallo && <Aviso>No pudimos cargar las donaciones. Revisá tu conexión y volvé a entrar.</Aviso>}
    {d?.donaciones.length === 0 && <p className="max-w-prose">Todavía no hay donaciones. Se reciben desde las noticias que tengan activado el botón Donar.</p>}
    {d && d.donaciones.length > 0 && <div className="grid max-w-3xl gap-8">
      {d.resumen.length > 0 && <section className="hoja" aria-labelledby="t-resumen">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h2 id="t-resumen" className="titulo text-3xl">Total confirmado</h2>
          <p className="titulo text-3xl tabular-nums">{pesos(d.resumen.reduce((t, r) => t + Number(r.total), 0))}</p></div>
        <ul className="renglones">{d.resumen.map((r) => <li key={r.noticia_id ?? r.noticia}><span className="min-w-0 grow wrap-anywhere">{r.noticia}<span className="block text-[.95rem]">{r.cantidad} {r.cantidad === 1 ? "donación" : "donaciones"}</span></span>
          <strong className="tabular-nums">{pesos(Number(r.total))}</strong></li>)}</ul></section>}
      <section aria-labelledby="t-lista"><h2 id="t-lista" className="titulo mb-3 text-2xl">Quiénes donaron</h2>
        <ul className="renglones">{d.donaciones.map((x) => <li key={x.id}><div className="min-w-0 grow wrap-anywhere"><strong>{x.nombre} {x.apellido}</strong>, {numeroSocio(x.numero_afiliado)}
          <span className="block">{x.noticia}</span>
          <span className="mt-1 block text-[.95rem]"><span className={`marca r-${x.estado}`}>{ESTADO[x.estado] ?? x.estado}</span> {fechaCorta(x.fecha_confirmacion ?? x.fecha_creacion)}{x.identificador_pago && `, operación ${x.identificador_pago}`}</span></div>
          <strong className="tabular-nums">{pesos(Number(x.importe))}</strong></li>)}</ul></section>
    </div>}
  </div>;
}
