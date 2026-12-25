import { Link } from "react-router-dom";
import { Bandera } from "../componentes/Bandera.tsx";
import { useCuenta } from "../datos/Datos.tsx";
import { BANDERA, type DatosSeccion } from "./distribucion.ts";
import { BLOQUES, type IdBloque } from "./index.tsx";

/** Dibuja una sección a partir de su lista de bloques. */
export function Seccion({ s }: { s: DatosSeccion }) {
  const { ficha } = useCuenta();
  const filas = s.bloques.map((f) => (Array.isArray(f) ? f : [f]).filter((id) => ficha || !BLOQUES[id].ficha)).filter((f) => f.length > 0);

  const bloque = (id: IdBloque) => {
    const { Vista, titulo, tarjeta, enlace } = BLOQUES[id];
    const visible = titulo && titulo !== s.titulo ? titulo : undefined;
    return <section key={id} className={tarjeta ? "hoja" : "bloque"} aria-labelledby={visible && `b-${id}`} data-invertido={s.resaltados?.includes(id) || undefined}>
      {visible && (enlace ? <div className="flex items-end justify-between gap-4"><h2 id={`b-${id}`} className="titulo text-3xl">{visible}</h2><Link to={enlace.a} className="enlace">{enlace.texto}<span className="sr-only"> en {visible}</span></Link></div>
        : <h2 id={`b-${id}`} className="titulo text-3xl">{visible}</h2>)}
      <Vista /></section>;
  };
  return <>
    {s.sinCabecera ? <h1 className="sr-only">{s.titulo}</h1> : <header className="apertura a-lleno">
      {BANDERA.secciones && <Bandera escudo={0} className="h-24 sm:h-40" />}
      <div className="apertura-titulo"><h1 className="titulo">{s.titulo}</h1><span className="titulo" aria-hidden>Xeneizes</span></div></header>}
    {s.volver && <Link to={s.volver.a} className="enlace mt-6">{s.volver.texto}</Link>}
    {filas.map((f) => <div key={f.join()} className={`fila ${f.length === 1 && BLOQUES[f[0]].ancho ? "a-lleno" : ""}`} data-cantidad={f.length}>{f.map(bloque)}</div>)}
  </>;
}
