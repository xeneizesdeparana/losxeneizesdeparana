import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { mensaje } from "../../comun/errores.ts";
import { hoy, MESES, numeroSocio, pesos } from "../../comun/formato.ts";
import { Aviso, Campo, Selector } from "../../componentes/Basicos.tsx";
import { Anios, ESTADO_CUOTA } from "../../componentes/Cuotas.tsx";
import { leerAnios, leerSeguimiento } from "../../servicios/administracion.ts";
import type { EstadoCuota, Seguimiento } from "../../tipos.ts";
import { Pestanas } from "./Pestanas.tsx";

const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function SeguimientoCuotas() {
  const actual = hoy().anio;
  const [anio, setAnio] = useState(actual), [anios, setAnios] = useState([actual]);
  const [filas, setFilas] = useState<Seguimiento[]>(), [error, setError] = useState("");
  const [texto, setTexto] = useState(""), [situacion, setSituacion] = useState("todos"), [categoria, setCategoria] = useState("");
  useEffect(() => { leerAnios(actual).then(setAnios, (e) => setError(mensaje(e))); }, [actual]);
  useEffect(() => {
    let vigente = true;
    leerSeguimiento(anio).then((f) => { if (vigente) { setFilas(f); setError(""); } }, (e) => { if (vigente) setError(mensaje(e)); });
    return () => { vigente = false; };
  }, [anio]);

  const buscado = plano(texto.trim());
  const visibles = (filas ?? []).filter((f) =>
    (!buscado || plano(`${f.nombre} ${f.apellido} ${f.nombre} ${numeroSocio(f.numero_afiliado)}`).includes(buscado))
    && (!categoria || f.categoria === categoria)
    && (situacion === "todos" || (situacion === "deuda" ? f.vencidas > 0 : f.vencidas === 0)));
  const conDeuda = filas?.filter((f) => f.vencidas > 0) ?? [];

  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    {error && <Aviso>{error}</Aviso>}
    {filas && (filas.length === 0
      ? <p>Todavía no hay afiliados. Cuando apruebes una solicitud, la persona aparece acá con sus cuotas.</p>
      : <>
        <p className="max-w-prose text-lg">{filas.length === 1 ? "Hay 1 afiliado" : `Hay ${filas.length} afiliados`}.{" "}
          {conDeuda.length === 0 ? "Nadie tiene cuotas vencidas." : <><strong>{conDeuda.length === 1 ? "1 tiene" : `${conDeuda.length} tienen`} cuotas vencidas</strong>, por {pesos(conDeuda.reduce((t, f) => t + Number(f.deuda), 0))} en total.</>}</p>
        <div className="my-7 grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Buscar" type="search" placeholder="Nombre o número" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <Selector etiqueta="Situación" value={situacion} onChange={(e) => setSituacion(e.target.value)}>
            <option value="todos">Todos</option><option value="deuda">Con cuotas vencidas</option><option value="aldia">Sin cuotas vencidas</option></Selector>
          <Selector etiqueta="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Todas</option>{[...new Set(filas.map((f) => f.categoria))].sort().map((c) => <option key={c}>{c}</option>)}</Selector>
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <Anios anios={anios} anio={anio} elegir={setAnio} />
          <ul className="flex flex-wrap gap-2" aria-label="Referencias">{(["pagada", "en_proceso", "pendiente", "vencida"] as EstadoCuota[]).map((e) =>
            <li key={e} className={`mes px-2 m-${e}`}>{ESTADO_CUOTA[e]}</li>)}</ul>
        </div>
        {visibles.length === 0 ? <p>Nadie coincide con esos filtros.</p> : <ul className="planilla">{visibles.map((f) => <li key={f.id}>
          <Link to={`/admin/afiliados/${f.id}`}>
            <span><strong>{f.apellido}, {f.nombre}</strong>
              <span className="block text-[.95rem]">N.º {numeroSocio(f.numero_afiliado)}, {f.categoria}{f.estado !== "activo" ? `, ${f.estado === "baja" ? "de baja" : "suspendido"}` : ""}{f.debito ? ", con débito" : ""}</span></span>
            <span className="meses">{MESES.map((m, i) => {
              const e = f.meses[i + 1];
              return <span key={m} className={`mes ${e ? `m-${e}` : ""}`} title={`${m}: ${e ? ESTADO_CUOTA[e] : "sin cuota"}`}>
                <span aria-hidden>{m[0].toUpperCase()}</span><span className="sr-only">{m}: {e ? ESTADO_CUOTA[e] : "sin cuota"}. </span></span>;
            })}</span>
            <span className="sm:text-right">{f.vencidas ? <><strong>{pesos(f.deuda)}</strong><span className="block text-[.95rem]">{f.vencidas === 1 ? "1 vencida" : `${f.vencidas} vencidas`}</span></> : "Al día"}</span>
          </Link></li>)}</ul>}
      </>)}
  </div>;
}
