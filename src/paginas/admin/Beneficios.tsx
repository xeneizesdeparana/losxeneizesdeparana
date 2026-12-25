import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ListaNegocios } from "../../bloques/Beneficios.tsx";
import { Area, Aviso, Boton, Campo, Confirmar, Tilde } from "../../componentes/Basicos.tsx";
import { ElegirImagen, type Imagen, Mover, mudar } from "../../componentes/ElegirImagen.tsx";
import { useAccion } from "../../datos/accion.ts";
import { leerReglas } from "../../datos/consultas.ts";
import { guardarBeneficio, leerBeneficios, quitarBeneficio } from "../../servicios/beneficios.ts";
import { guardarConImagenes, urlImagen } from "../../servicios/imagenes.ts";
import type { Beneficio, Categoria, Negocio } from "../../tipos.ts";
import { Pestanas } from "./Pestanas.tsx";

export function PanelBeneficios() {
  const [d, setD] = useState<{ lista: Beneficio[]; categorias: Categoria[] }>(), [fallo, setFallo] = useState(false), [editando, setEditando] = useState<string>();
  const leer = useCallback(() => Promise.all([leerBeneficios(true), leerReglas()]).then(([lista, r]) => { setD({ lista, categorias: r.categorias }); setFallo(false); }, () => setFallo(true)), []);
  useEffect(() => { leer(); }, [leer]);
  const form = (b?: Beneficio) => <Formulario key={b?.id} b={b} categorias={d!.categorias} cerrar={async () => { await leer(); setEditando(undefined); }} cancelar={() => setEditando(undefined)} />;
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    {fallo && <Aviso>No pudimos cargar los beneficios. Revisá tu conexión y volvé a entrar.</Aviso>}
    {d && <div className="grid max-w-3xl gap-6">
      {editando === "nuevo" ? form() : <Boton className="justify-self-start" onClick={() => setEditando("nuevo")}>Agregar beneficios</Boton>}
      {d.lista.length === 0 && editando !== "nuevo" && <p>Todavía no hay beneficios. Armá uno por categoría y sumale los locales con descuento.</p>}
      {d.lista.map((b) => editando === b.id ? form(b) : <Tarjeta key={b.id} b={b} categorias={d.categorias} leer={leer} editar={() => setEditando(b.id)} />)}
    </div>}
  </div>;
}

function Tarjeta({ b, categorias, leer, editar }: { b: Beneficio; categorias: Categoria[]; leer: () => Promise<void>; editar: () => void }) {
  const { ocupado, error, hacer } = useAccion(), [quitar, setQuitar] = useState(false), { id, ...datos } = b;
  const para = b.categorias ? categorias.filter((c) => b.categorias!.includes(c.id)).map((c) => c.nombre).join(", ") || "ninguna categoría vigente" : "todas las categorías";
  return <section className="hoja" aria-label={b.titulo}>
    <div><h2 className="titulo text-3xl wrap-anywhere">{b.titulo}</h2>
      <p className="mt-2"><span className={`marca ${b.publicado ? "m-pagada" : ""}`}>{b.publicado ? "Publicado" : "Oculto"}</span> Para {para}.</p></div>
    {b.detalle && <p className="whitespace-pre-line wrap-anywhere">{b.detalle}</p>}
    <ListaNegocios negocios={b.negocios} />
    {error && <Aviso>{error}</Aviso>}
    {quitar ? <Confirmar pregunta="¿Eliminar estos beneficios?" detalle="Se borran también sus logos. Si solo querés que no se vean, ocultalos." boton="Eliminar" ocupado={ocupado}
      aceptar={() => hacer(async () => { await guardarConImagenes("beneficios", [], b.negocios.map((n) => n.logo), () => quitarBeneficio(id)); await leer(); })} cancelar={() => setQuitar(false)} />
      : <div className="flex flex-wrap gap-3"><Boton variante="linea" onClick={editar}>Editar</Boton>
        <Boton variante="linea" ocupado={ocupado} onClick={() => hacer(async () => { await guardarBeneficio(id, { ...datos, publicado: !b.publicado }); await leer(); })}>{b.publicado ? "Ocultar" : "Publicar"}</Boton>
        <Boton variante="texto" onClick={() => setQuitar(true)}>Eliminar</Boton></div>}
  </section>;
}

type Item = Negocio & { clave: string; nuevo?: Imagen };
const vacio = (): Item => ({ clave: crypto.randomUUID(), logo: null, nombre: "", descuento: "", direccion: "" });

function Formulario({ b, categorias, cerrar, cancelar }: { b?: Beneficio; categorias: Categoria[]; cerrar: () => Promise<void>; cancelar: () => void }) {
  const { ocupado, error, hacer } = useAccion(), [todas, setTodas] = useState(b ? !b.categorias : false);
  const [negocios, setNegocios] = useState<Item[]>(() => b?.negocios.map((n) => ({ ...n, clave: crypto.randomUUID() })) ?? [vacio()]);
  const cambiar = (clave: string, d: Partial<Item>) => setNegocios((l) => l.map((x) => (x.clave === clave ? { ...x, ...d } : x)));
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), t = (k: string) => String(f.get(k) ?? "").trim();
    hacer(async () => {
      await guardarConImagenes("beneficios", negocios.map((n) => n.nuevo?.archivo ?? n.logo), b?.negocios.map((n) => n.logo) ?? [], (rutas) => guardarBeneficio(b?.id ?? null, {
        titulo: t("titulo"), detalle: t("detalle"), publicado: f.has("publicado"), categorias: todas ? null : f.getAll("categoria").map(String),
        negocios: negocios.map((n, i) => ({ logo: rutas[i], nombre: n.nombre.trim(), direccion: n.direccion.trim(), descuento: n.descuento.trim().replace(/^\d{1,3}$/, "$&%") })),
      }));
      await cerrar();
    });
  }
  return <form onSubmit={guardar} className="hoja" aria-label={b ? `Editar ${b.titulo}` : "Beneficios nuevos"}>
    <h2 className="titulo text-3xl">{b ? "Editar beneficios" : "Beneficios nuevos"}</h2>
    <Campo etiqueta="Título" name="titulo" defaultValue={b?.titulo} maxLength={120} placeholder="Categoría 1" required />
    <Area etiqueta="Texto" name="detalle" rows={3} defaultValue={b?.detalle} maxLength={2000} ayuda="Opcional. Por ejemplo, cómo se pide el descuento." />
    <fieldset className="grid gap-3"><legend className="mb-2 font-semibold">Quiénes lo ven</legend>
      <Tilde checked={todas} onChange={(e) => setTodas(e.target.checked)}>Todas las categorías</Tilde>
      {!todas && categorias.map((c) => <Tilde key={c.id} name="categoria" value={c.id} defaultChecked={b?.categorias?.includes(c.id)}>{c.nombre}</Tilde>)}</fieldset>
    <div className="grid gap-5"><h3 className="titulo text-2xl">Locales y emprendimientos</h3>
      {negocios.map((n, i) => <fieldset key={n.clave} className="grid gap-4 border-t border-linea pt-4"><legend className="sr-only">Local {i + 1}</legend>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><span className="vale-logo size-20!">{n.nuevo || n.logo ? <img src={n.nuevo?.vista ?? urlImagen(n.logo!)} alt="Logo" /> : <span className="titulo" aria-hidden>{n.nombre[0] ?? "?"}</span>}</span>
          <ElegirImagen variante="texto" texto={n.nuevo || n.logo ? "Cambiar logo" : "Subir logo"} lado={480} elegidas={([x]) => cambiar(n.clave, { nuevo: x })} />
          {(n.nuevo || n.logo) && <Boton variante="texto" onClick={() => cambiar(n.clave, { nuevo: undefined, logo: null })}>Sin logo</Boton>}
          <span className="ml-auto"><Mover i={i} total={negocios.length} nombre={n.nombre || `local ${i + 1}`} mover={(h) => setNegocios(mudar(negocios, i, h))} /></span></div>
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]"><Campo etiqueta="Nombre" value={n.nombre} maxLength={80} required onChange={(e) => cambiar(n.clave, { nombre: e.target.value })} />
          <Campo etiqueta="Descuento" value={n.descuento} maxLength={30} placeholder="20% o 2x1" onChange={(e) => cambiar(n.clave, { descuento: e.target.value })} /></div>
        <Campo etiqueta="Dirección" value={n.direccion} maxLength={160} placeholder="Opcional" onChange={(e) => cambiar(n.clave, { direccion: e.target.value })} />
        <Boton variante="texto" onClick={() => setNegocios(negocios.filter((x) => x !== n))}>Quitar {n.nombre || "este local"}</Boton></fieldset>)}
      <Boton variante="linea" onClick={() => setNegocios([...negocios, vacio()])}>Agregar otro local</Boton></div>
    <Tilde name="publicado" defaultChecked={b?.publicado ?? true}>Que lo vean los afiliados. Si no, queda guardado solo en el panel.</Tilde>
    {error && <Aviso>{error}</Aviso>}
    <div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={ocupado}>Guardar</Boton><Boton variante="texto" onClick={cancelar}>Cancelar</Boton></div>
  </form>;
}
