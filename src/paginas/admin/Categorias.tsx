import { type FormEvent, useCallback, useEffect, useState } from "react";
import { pesos } from "../../comun/formato.ts";
import { Aviso, Boton, Campo, Tilde } from "../../componentes/Basicos.tsx";
import { useAccion } from "../../datos/accion.ts";
import { leerReglas } from "../../datos/consultas.ts";
import { usePuede } from "../../datos/Datos.tsx";
import { guardarCategoria, quitarCategoria } from "../../servicios/administracion.ts";
import type { Categoria } from "../../tipos.ts";
import { Pestanas } from "./Pestanas.tsx";

export function Categorias() {
  const [lista, setLista] = useState<Categoria[]>(), [editando, setEditando] = useState<string>(), [fallo, setFallo] = useState(false);
  const leer = useCallback(() => leerReglas().then((d) => { setLista(d.categorias); setFallo(false); }, () => setFallo(true)), []);
  useEffect(() => { leer(); }, [leer]);
  const puede = usePuede();
  const { ocupado, error, hacer } = useAccion();
  const cobro = ({ id, ...c }: Categoria) => hacer(async () => { await guardarCategoria(id, { ...c, cobro_activo: !c.cobro_activo }, false); await leer(); });
  const cerrar = async () => { await leer(); setEditando(undefined); };
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    {fallo && <Aviso>No pudimos cargar las categorías. Revisá tu conexión y volvé a entrar.</Aviso>}
    {error && <div className="mb-6"><Aviso>{error}</Aviso></div>}
    {lista && <div className="grid gap-6">
      {lista.map((c) => editando === c.id ? <Formulario key={c.id} c={c} cerrar={cerrar} cancelar={() => setEditando(undefined)} />
        : <section key={c.id} className="hoja">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 className="titulo text-3xl">{c.nombre}</h2><p className="text-lg font-bold tabular-nums">{pesos(c.importe_mensual)} por mes</p></div>
          <p><span className={`marca ${c.cobro_activo ? "m-pagada" : ""}`}>{c.cobro_activo ? "Cobro activado" : "Cobro desactivado"}</span>{!c.cobro_activo && " No se emiten cuotas de esta categoría."}</p>
          {!c.activa && <p><span className="marca">Fuera de uso</span></p>}
          {c.descripcion && <p>{c.descripcion}</p>}
          {c.beneficios.length > 0 && <ul className="grid gap-1">{c.beneficios.map((b) => <li key={b} className="beneficio">{b}</li>)}</ul>}
          <div className="flex flex-wrap gap-3">
            <Boton variante="linea" aria-label={`Editar ${c.nombre}`} onClick={() => setEditando(c.id)}>Editar</Boton>
            {puede("importes") && <Boton variante="linea" ocupado={ocupado} aria-label={`${c.cobro_activo ? "Desactivar" : "Activar"} el cobro de ${c.nombre}`} onClick={() => cobro(c)}>{c.cobro_activo ? "Desactivar cobro" : "Activar cobro"}</Boton>}
          </div>
        </section>)}
      {editando === "nueva" ? <Formulario cerrar={cerrar} cancelar={() => setEditando(undefined)} />
        : puede("categorias") && puede("importes") && <Boton className="justify-self-start" onClick={() => setEditando("nueva")}>Crear categoría</Boton>}
    </div>}
  </div>;
}

function Formulario({ c, cerrar, cancelar }: { c?: Categoria; cerrar: () => Promise<void>; cancelar: () => void }) {
  const { ocupado, error, hacer } = useAccion(), puede = usePuede();
  const textos = puede("categorias"), importes = puede("importes");
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), t = (n: string) => String(f.get(n) ?? "").trim();
    hacer(async () => {
      await guardarCategoria(c?.id ?? null, {
        nombre: textos ? t("nombre") : c!.nombre, descripcion: textos ? t("descripcion") : c!.descripcion, activa: textos ? f.has("activa") : c!.activa,
        beneficios: textos ? t("beneficios").split("\n").map((b) => b.trim()).filter(Boolean) : c!.beneficios,
        importe_mensual: importes ? Number(t("importe")) : c!.importe_mensual, cobro_activo: importes ? f.has("cobro") : c!.cobro_activo,
      }, f.has("impagas"));
      await cerrar();
    });
  }
  return <form onSubmit={guardar} className="hoja" aria-label={c ? `Editar ${c.nombre}` : "Categoría nueva"}>
    <h2 className="titulo text-3xl">{c ? `Editar ${c.nombre}` : "Categoría nueva"}</h2>
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Nombre" name="nombre" defaultValue={c?.nombre} maxLength={60} required disabled={!textos} />
      <Campo etiqueta="Importe mensual en pesos" name="importe" type="number" inputMode="decimal" min="1" step="0.01" defaultValue={c?.importe_mensual} required disabled={!importes} />
    </div>
    {importes && <Tilde name="cobro" defaultChecked={c?.cobro_activo ?? false}>Cobro activado. Se emite una cuota por mes a cada afiliado de esta categoría; al activarlo sale enseguida la del mes en curso.</Tilde>}
    {textos && <>
    <Campo etiqueta="Descripción" name="descripcion" defaultValue={c?.descripcion} maxLength={300} />
    <label className="grid gap-1.5"><span className="font-semibold">Beneficios, uno por renglón</span>
      <textarea name="beneficios" className="campo" defaultValue={c?.beneficios.join("\n")} /></label>
    <Tilde name="activa" defaultChecked={c?.activa ?? true}>Disponible para elegir. Si la sacás de uso, quienes ya la tienen la conservan.</Tilde>
    </>}
    {c && importes && <Tilde name="impagas">Aplicar el importe también a las cuotas ya emitidas que estén sin pagar. Si no, vale desde las próximas.</Tilde>}
    {error && <Aviso>{error}</Aviso>}
    <div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={ocupado}>Guardar</Boton><Boton variante="texto" onClick={cancelar}>Cancelar</Boton>
      {c && textos && <Boton variante="texto" ocupado={ocupado} onClick={() => hacer(async () => { await quitarCategoria(c.id); await cerrar(); })}>Eliminar categoría</Boton>}</div>
  </form>;
}
