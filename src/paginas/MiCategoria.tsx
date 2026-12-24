import { type FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fechaLarga, hoy, pesos } from "../comun/formato.ts";
import { Aviso, Boton } from "../componentes/Basicos.tsx";
import { useAccion } from "../datos/accion.ts";
import { leerReglas } from "../datos/consultas.ts";
import { useDatos } from "../datos/Datos.tsx";
import { cambiarCategoria } from "../servicios/afiliacion.ts";
import type { Categoria, Reglas } from "../tipos.ts";

export function MiCategoria() {
  const { afiliado: a, recargar } = useDatos();
  const [datos, setDatos] = useState<{ reglas: Reglas; categorias: Categoria[] }>(), [fallo, setFallo] = useState(false);
  const [elegida, setElegida] = useState("");
  const { ocupado, error, listo, hacer } = useAccion();
  useEffect(() => { leerReglas().then(setDatos, () => setFallo(true)); }, []);

  const r = datos?.reglas, { dia } = hoy();
  const enFecha = r && r.cambio_permitido && dia >= r.cambio_desde && dia <= r.cambio_hasta;
  const puede = enFecha && a.estado === "activo";
  const rango = r && (r.cambio_desde === r.cambio_hasta ? `el día ${r.cambio_desde}` : r.cambio_desde === 1 && r.cambio_hasta === 31 ? "cualquier día" : `del ${r.cambio_desde} al ${r.cambio_hasta}`);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (await hacer(async () => { await cambiarCategoria(elegida); await recargar(); }, "Guardamos tu cambio de categoría.")) setElegida("");
  }
  return <div>
    <Link to="/" className="enlace">Volver al inicio</Link>
    <h1 className="titulo mt-3 text-4xl sm:text-5xl">Categorías</h1>
    {fallo && <div className="mt-6"><Aviso>No pudimos cargar las categorías. Revisá tu conexión y volvé a entrar.</Aviso></div>}
    {r && <form onSubmit={guardar} className="mt-6 grid gap-6">
      <p className="max-w-prose">
        {!r.cambio_permitido ? "Los cambios de categoría los hace la administración. Escribiles si querés cambiar."
          : a.estado !== "activo" ? "Tu afiliación no está activa, así que no podés cambiar de categoría. Consultá con la administración."
          : <>Podés cambiar <strong>{rango} de cada mes</strong>{enFecha ? "" : ", así que hoy no está habilitado"}. {r.cambio_rige === "inmediato"
            ? "La categoría cambia al momento y el importe nuevo se cobra desde la próxima cuota." : "El cambio y el importe nuevo rigen desde el mes siguiente."}</>}</p>
      {a.proxima && <div className="grid justify-items-start gap-3"><Aviso tipo="info">Desde el {fechaLarga(a.categoria_proxima_desde!)} pasás a {a.proxima.nombre}.</Aviso>
        <Boton variante="linea" ocupado={ocupado} onClick={() => hacer(async () => { await cambiarCategoria(a.categoria_id); await recargar(); }, `Seguís en ${a.categorias.nombre}.`)}>Quedarme en {a.categorias.nombre}</Boton></div>}
      <fieldset className="grid gap-3"><legend className="sr-only">Categorías disponibles</legend>
        {datos.categorias.filter((c) => c.activa || c.id === a.categoria_id).map((c) => {
          const actual = c.id === a.categoria_id;
          return <label key={c.id} className="opcion items-start! bg-papel">
            {puede && <input type="radio" name="categoria" className="mt-1" disabled={actual || c.id === a.categoria_proxima_id} checked={elegida === c.id} onChange={() => setElegida(c.id)} />}
            <span className="grow"><span className="flex flex-wrap items-baseline justify-between gap-x-4">
              <strong className="titulo text-xl">{c.nombre}</strong><span className="font-bold tabular-nums">{pesos(c.importe_mensual)} por mes</span></span>
              {actual && <span className="marca my-1">Tu categoría</span>}
              {c.descripcion && <span className="block">{c.descripcion}</span>}
              {c.beneficios.map((b) => <span key={b} className="beneficio mt-1 block">{b}</span>)}</span>
          </label>;
        })}
      </fieldset>
      {error && <Aviso>{error}</Aviso>}{listo && <Aviso tipo="info">{listo}</Aviso>}
      {puede && <Boton type="submit" ocupado={ocupado} disabled={!elegida} className="justify-self-start">Cambiar de categoría</Boton>}
    </form>}
  </div>;
}
