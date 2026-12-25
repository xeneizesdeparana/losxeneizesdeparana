import { type FormEvent, useEffect, useState } from "react";
import { Aviso, Boton, Campo, Selector, Tilde } from "../../componentes/Basicos.tsx";
import { useAccion } from "../../datos/accion.ts";
import { leerReglas } from "../../datos/consultas.ts";
import { guardarReglas } from "../../servicios/administracion.ts";
import type { Reglas } from "../../tipos.ts";
import { Pestanas } from "./Pestanas.tsx";

export function PanelReglas() {
  const [reglas, setReglas] = useState<Reglas>(), [fallo, setFallo] = useState(false);
  useEffect(() => { leerReglas().then((d) => setReglas(d.reglas), () => setFallo(true)); }, []);
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    {fallo && <Aviso>No pudimos cargar las reglas. Revisá tu conexión y volvé a entrar.</Aviso>}
    {reglas && <Formulario r={reglas} />}
  </div>;
}

function Formulario({ r }: { r: Reglas }) {
  const [soloHasta, setSoloHasta] = useState(r.alta_cobra_hasta_dia !== null), [permitido, setPermitido] = useState(r.cambio_permitido);
  const { ocupado, error, listo, hacer } = useAccion();
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), n = (k: string) => Number(f.get(k));
    hacer(() => guardarReglas({
      dia_vencimiento: n("vencimiento"), dias_primera_cuota: n("primera"), alta_cobra_hasta_dia: soloHasta ? n("hasta_alta") : null,
      cambio_permitido: permitido, cambio_desde: permitido ? n("desde") : r.cambio_desde, cambio_hasta: permitido ? n("hasta") : r.cambio_hasta,
      cambio_rige: permitido ? String(f.get("rige")) as Reglas["cambio_rige"] : r.cambio_rige,
    }), "Guardamos las reglas. Valen desde ahora.");
  }
  const dia = { type: "number", inputMode: "numeric", required: true } as const;
  return <form onSubmit={guardar} className="grid gap-6">
    <section className="hoja"><h2 className="titulo text-3xl">Vencimientos</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo {...dia} etiqueta="Las cuotas vencen el día" name="vencimiento" min="1" max="28" defaultValue={r.dia_vencimiento} ayuda="Del 1 al 28. Vale para las próximas cuotas. En la ficha de cada afiliado podés poner otro día." />
        <Campo {...dia} etiqueta="Días para pagar la primera cuota" name="primera" min="0" max="60" defaultValue={r.dias_primera_cuota} ayuda="Se cuentan desde el alta, así nadie empieza con una cuota vencida." /></div>
    </section>
    <section className="hoja"><h2 className="titulo text-3xl">Mes de alta</h2>
      <Selector etiqueta="El mes en que alguien se suma" value={soloHasta ? "hasta" : "siempre"} onChange={(e) => setSoloHasta(e.target.value === "hasta")}>
        <option value="siempre">Se cobra siempre</option><option value="hasta">Se cobra solo si se suma hasta cierto día</option></Selector>
      {soloHasta && <Campo {...dia} etiqueta="Se cobra si se suma hasta el día" name="hasta_alta" min="1" max="28" defaultValue={r.alta_cobra_hasta_dia ?? 15} ayuda="Quien se suma después paga desde el mes siguiente y tiene los beneficios sin cargo hasta entonces." />}
    </section>
    <section className="hoja"><h2 className="titulo text-3xl">Cambio de categoría</h2>
      <Tilde checked={permitido} onChange={(e) => setPermitido(e.target.checked)}>Cada afiliado puede cambiar su categoría</Tilde>
      {permitido && <>
        <div className="grid grid-cols-2 gap-4"><Campo {...dia} etiqueta="Desde el día" name="desde" min="1" max="31" defaultValue={r.cambio_desde} />
          <Campo {...dia} etiqueta="Hasta el día" name="hasta" min="1" max="31" defaultValue={r.cambio_hasta} /></div>
        <Selector etiqueta="El cambio rige" name="rige" defaultValue={r.cambio_rige}>
          <option value="mes_siguiente">Desde el mes siguiente</option><option value="inmediato">En el momento</option></Selector>
        <p>Si rige en el momento, la persona usa los beneficios nuevos antes de pagar el importe nuevo.</p></>}
    </section>
    {error && <Aviso>{error}</Aviso>}{listo && <Aviso tipo="info">{listo}</Aviso>}
    <Boton type="submit" ocupado={ocupado} className="justify-self-start">Guardar reglas</Boton>
  </form>;
}
