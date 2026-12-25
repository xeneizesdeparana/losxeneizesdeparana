import { type FormEvent, useCallback, useEffect, useState } from "react";
import { fechaCorta, fechaLarga, hoy, mayuscula, MESES } from "../../comun/formato.ts";
import { Area, Aviso, Boton, Campo, Confirmar, Selector, Tilde } from "../../componentes/Basicos.tsx";
import { Ganadores } from "../../componentes/Ganadores.tsx";
import { useAccion } from "../../datos/accion.ts";
import { leerReglas } from "../../datos/consultas.ts";
import { contarParticipantes, guardarSorteo, guardarSorteoAutomatico, leerSorteoAutomatico, leerSorteos, publicarSorteo, quitarSorteo, sortear } from "../../servicios/secciones.ts";
import type { Categoria, ConteoSorteo, GrupoSorteo, Sorteo, SorteoAutomatico } from "../../tipos.ts";
import { Pestanas } from "./Pestanas.tsx";

interface Todo { sorteos: Sorteo[]; auto: SorteoAutomatico; categorias: Categoria[]; conteo: ConteoSorteo }

export function PanelSorteos() {
  const [d, setD] = useState<Todo>(), [fallo, setFallo] = useState(false), [editando, setEditando] = useState<string>(), [girando, setGirando] = useState<string>();
  const leer = useCallback(async () => {
    try {
      const [sorteos, auto, r, conteo] = await Promise.all([leerSorteos(true), leerSorteoAutomatico(), leerReglas(), contarParticipantes()]);
      setD({ sorteos, auto, categorias: r.categorias, conteo }); setFallo(false);
    } catch { setFallo(true); }
  }, []);
  useEffect(() => { leer(); }, [leer]);
  const cerrar = async () => { await leer(); setEditando(undefined); };
  // Lo que se cargó la última vez sirve de punto de partida para el mes siguiente.
  const previos = d && (d.sorteos[0]?.grupos ?? (d.auto.grupos.length ? d.auto.grupos : undefined));
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    {fallo && <Aviso>No pudimos cargar los sorteos. Revisá tu conexión y volvé a entrar.</Aviso>}
    {d && <div className="grid max-w-3xl gap-6">
      {editando === "nuevo" ? <Formulario d={d} previos={previos} cerrar={cerrar} cancelar={() => setEditando(undefined)} />
        : <Boton className="justify-self-start" onClick={() => setEditando("nuevo")}>Armar sorteo</Boton>}
      {d.sorteos.length === 0 && editando !== "nuevo" && <p>Todavía no hay sorteos. Armá el primero: elegís las categorías, cargás los premios y tocás Sortear.</p>}
      {d.sorteos.map((s) => editando === s.id ? <Formulario key={s.id} s={s} d={d} cerrar={cerrar} cancelar={() => setEditando(undefined)} />
        : <Tarjeta key={s.id} s={s} categorias={d.categorias} girar={girando === s.id} leer={leer} editar={() => setEditando(s.id)} alSortear={() => setGirando(s.id)} />)}
      <Automatico key={`auto-${d.auto.proximo}`} d={d} leer={leer} />
    </div>}
  </div>;
}

const ESTADO = { borrador: "Sin sortear", sorteado: "Sorteado, sin publicar", publicado: "Publicado" };

function Tarjeta({ s, categorias, girar, leer, editar, alSortear }: { s: Sorteo; categorias: Categoria[]; girar: boolean; leer: () => Promise<void>; editar: () => void; alSortear: () => void }) {
  const { ocupado, error, hacer } = useAccion(), [pregunta, setPregunta] = useState<"eliminar" | "repetir">();
  const tirar = (repetir: boolean) => hacer(async () => { await sortear(s.id, repetir); alSortear(); setPregunta(undefined); await leer(); });
  const nombre = (id: string | null) => (id ? categorias.find((c) => c.id === id)?.nombre ?? "Categoría eliminada" : "Todas las categorías juntas");
  return <section className="hoja" aria-label={s.nombre}>
    <div><h2 className="titulo text-3xl wrap-anywhere">{s.nombre}</h2>
      <p className="mt-2"><span className={`marca ${s.estado === "publicado" ? "m-pagada" : s.estado === "sorteado" ? "m-en_proceso" : ""}`}>{ESTADO[s.estado]}</span>
        {s.fecha_sorteo && ` El ${fechaCorta(s.fecha_sorteo)}`}{s.automatico && ", automático"}</p></div>
    {s.detalle && <p className="whitespace-pre-line wrap-anywhere">{s.detalle}</p>}
    {s.estado === "borrador" ? <ul className="grid gap-3">{s.grupos.map((g) => <li key={g.categoria_id ?? "todas"} className="beneficio wrap-anywhere"><strong>{nombre(g.categoria_id)}</strong>, {g.participan === "al_dia" ? "quienes están al día" : "todos"}: {g.premios.join(", ")}</li>)}</ul>
      // La clave cambia con cada sorteo para que los números vuelvan a girar.
      : <div aria-live="polite"><Ganadores key={s.fecha_sorteo} lista={s.sorteo_ganadores} girar={girar} conteo /></div>}
    {error && <Aviso>{error}</Aviso>}
    {pregunta === "eliminar" && <Confirmar pregunta={`¿Eliminar ${s.nombre}?`} detalle={s.estado === "publicado" ? "También desaparece de la sección Sorteos. No se puede recuperar." : "No se puede recuperar."} boton="Eliminar" ocupado={ocupado}
      aceptar={() => hacer(async () => { await quitarSorteo(s.id); await leer(); })} cancelar={() => setPregunta(undefined)} />}
    {pregunta === "repetir" && <Confirmar pregunta="¿Sortear de nuevo?" detalle="Salen otros ganadores y se pierden los de ahora. En Cambios queda anotado cada sorteo." boton="Sortear de nuevo" ocupado={ocupado}
      aceptar={() => tirar(true)} cancelar={() => setPregunta(undefined)} />}
    {!pregunta && <div className="flex flex-wrap gap-3">
      {s.estado === "borrador" && <Boton ocupado={ocupado} onClick={() => tirar(false)}>{ocupado ? "Sorteando" : "Sortear"}</Boton>}
      {s.estado === "sorteado" && <><Boton ocupado={ocupado} onClick={() => hacer(async () => { await publicarSorteo(s.id, true); await leer(); })}>Publicar</Boton>
        <Boton variante="linea" onClick={() => setPregunta("repetir")}>Sortear de nuevo</Boton></>}
      {s.estado === "publicado" && <Boton variante="linea" ocupado={ocupado} onClick={() => hacer(async () => { await publicarSorteo(s.id, false); await leer(); })}>Quitar de Sorteos</Boton>}
      <Boton variante="linea" onClick={editar}>Editar</Boton>
      <Boton variante="texto" onClick={() => setPregunta("eliminar")}>Eliminar</Boton></div>}
  </section>;
}

// -------------------------------------------------- Categorías y premios
type Eleccion = Record<string, { va: boolean; participan: GrupoSorteo["participan"]; premios: string }>;
const TODAS = "todas";

function useGrupos({ categorias }: Todo, inicial: GrupoSorteo[] | undefined) {
  // Una categoría fuera de uso se ofrece solo si ya estaba elegida.
  const claves = [...categorias.filter((c) => c.activa || inicial?.some((g) => g.categoria_id === c.id)).map((c) => c.id), TODAS];
  const [elegido, setElegido] = useState<Eleccion>(() => Object.fromEntries(claves.map((k) => {
    const g = inicial?.find((x) => (x.categoria_id ?? TODAS) === k);
    return [k, { va: inicial ? Boolean(g) : k !== TODAS, participan: g?.participan ?? "al_dia", premios: g?.premios.join("\n") ?? "" }];
  })));
  const grupos = (): GrupoSorteo[] => claves.filter((k) => elegido[k].va).map((k) => ({
    categoria_id: k === TODAS ? null : k, participan: elegido[k].participan, premios: elegido[k].premios.split("\n").map((p) => p.trim()).filter(Boolean),
  }));
  return { claves, elegido, cambiar: (k: string, x: Partial<Eleccion[string]>) => setElegido((e) => ({ ...e, [k]: { ...e[k], ...x } })), grupos };
}

function Grupos({ d, g: { claves, elegido, cambiar } }: { d: Todo; g: ReturnType<typeof useGrupos> }) {
  const cuantos = (k: string, tipo: GrupoSorteo["participan"]) => k === TODAS ? Object.values(d.conteo).reduce((n, c) => n + c[tipo], 0) : d.conteo[k]?.[tipo] ?? 0;
  return <fieldset className="grid gap-3"><legend className="mb-3 font-semibold">Categorías y premios</legend>
    {claves.map((k) => {
      const e = elegido[k], nombre = k === TODAS ? "Todas las categorías juntas" : d.categorias.find((c) => c.id === k)!.nombre;
      return <div key={k} role="group" aria-label={nombre} className={`grid gap-4 border p-4 ${e.va ? "border-acento" : "border-linea"}`}>
        <Tilde checked={e.va} onChange={(x) => cambiar(k, { va: x.target.checked })}><strong>{nombre}</strong>{k === TODAS && <span className="block text-[.95rem]">Un sorteo aparte, sin separar por categoría. Quien ya ganó en la suya no participa.</span>}</Tilde>
        {e.va && <><Selector etiqueta="Participan" value={e.participan} onChange={(x) => cambiar(k, { participan: x.target.value as GrupoSorteo["participan"] })}>
          <option value="al_dia">Quienes no deben (hoy {cuantos(k, "al_dia")})</option><option value="todos">Todos (hoy {cuantos(k, "todos")})</option></Selector>
          <Area etiqueta="Premios, uno por renglón" value={e.premios} onChange={(x) => cambiar(k, { premios: x.target.value })} rows={3} required ayuda="Sale un ganador por cada renglón." /></>}
      </div>;
    })}</fieldset>;
}

function Formulario({ s, d, previos, cerrar, cancelar }: { s?: Sorteo; d: Todo; previos?: GrupoSorteo[]; cerrar: () => Promise<void>; cancelar: () => void }) {
  const { ocupado, error, hacer } = useAccion(), g = useGrupos(d, s?.grupos ?? previos);
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    hacer(async () => { await guardarSorteo(s?.id ?? null, { nombre: String(f.get("nombre")), detalle: String(f.get("detalle")), grupos: g.grupos() }); await cerrar(); });
  }
  return <form onSubmit={guardar} className="hoja" aria-label={s ? `Editar ${s.nombre}` : "Sorteo nuevo"}>
    <h2 className="titulo text-3xl">{s ? "Editar sorteo" : "Sorteo nuevo"}</h2>
    {s?.estado === "sorteado" && <Aviso tipo="info">Si cambiás premios o quiénes participan, se borran los ganadores y hay que sortear de nuevo.</Aviso>}
    {s?.estado === "publicado" && <Aviso tipo="info">Está publicado: podés cambiar el nombre y el texto. Para cambiar premios, primero quitalo de Sorteos.</Aviso>}
    <Campo etiqueta="Nombre" name="nombre" defaultValue={s?.nombre ?? `Sorteo ${mayuscula(MESES[hoy().mes - 1])}`} maxLength={80} required />
    <Area etiqueta="Texto para los afiliados, si hace falta" name="detalle" rows={2} defaultValue={s?.detalle} maxLength={500} ayuda="Por ejemplo, cómo y hasta cuándo se retiran los premios." />
    {s?.estado !== "publicado" && <Grupos d={d} g={g} />}
    {error && <Aviso>{error}</Aviso>}
    <div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={ocupado}>Guardar</Boton><Boton variante="texto" onClick={cancelar}>Cancelar</Boton></div>
  </form>;
}

function Automatico({ d, leer }: { d: Todo; leer: () => Promise<void> }) {
  const a = d.auto, [abierto, setAbierto] = useState(false), [activo, setActivo] = useState(a.activo);
  const { ocupado, error, hacer } = useAccion(), g = useGrupos(d, a.grupos.length ? a.grupos : d.sorteos[0]?.grupos);
  const hora = (h: number) => `${String(h).padStart(2, "0")}:00`;
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const datos = activo ? { activo, nombre: String(f.get("nombre")), detalle: String(f.get("detalle")), dia: Number(f.get("dia")), hora: Number(f.get("hora")), publicar: f.get("publicar") === "si", grupos: g.grupos() }
      : { activo, nombre: a.nombre, detalle: a.detalle, dia: a.dia, hora: a.hora, publicar: a.publicar, grupos: a.grupos };
    hacer(async () => { await guardarSorteoAutomatico(datos); await leer(); setAbierto(false); });
  }
  return <section className="hoja" aria-labelledby="t-auto">
    <div><h2 id="t-auto" className="titulo text-3xl">Sorteo automático</h2>
      <p className="mt-2"><span className={`marca ${a.activo ? "m-pagada" : ""}`}>{a.activo ? "Activado" : "Desactivado"}</span>{" "}
        {a.proximo ? `El próximo es el ${fechaLarga(a.proximo)} a las ${hora(a.hora)}. ${a.publicar ? "Se publica solo." : "Después lo publicás vos."}` : "Hace un sorteo por mes sin que nadie tenga que entrar."}</p></div>
    {!abierto ? <Boton variante="linea" className="justify-self-start" onClick={() => { setActivo(true); setAbierto(true); }}>{a.activo ? "Cambiar" : "Configurar y activar"}</Boton>
      : <form onSubmit={guardar} className="grid gap-5">
        <Tilde checked={activo} onChange={(e) => setActivo(e.target.checked)}>Hacer un sorteo automático todos los meses</Tilde>
        {activo && <><div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Día del mes" name="dia" type="number" inputMode="numeric" min="1" max="31" defaultValue={a.dia} required ayuda="Con 31 se hace siempre el último día del mes." />
          <Selector etiqueta="Hora" name="hora" defaultValue={a.hora}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hora(h)}</option>)}</Selector></div>
          <Campo etiqueta="Nombre" name="nombre" defaultValue={a.nombre} maxLength={60} required ayuda="Donde dice {mes} va el nombre del mes." />
          <Area etiqueta="Texto para los afiliados, si hace falta" name="detalle" rows={2} defaultValue={a.detalle} maxLength={500} />
          <Selector etiqueta="Después de sortear" name="publicar" defaultValue={a.publicar ? "si" : "no"}><option value="si">Publicar enseguida</option><option value="no">Esperar a que alguien publique</option></Selector>
          <Grupos d={d} g={g} /></>}
        {error && <Aviso>{error}</Aviso>}
        <div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={ocupado}>Guardar</Boton><Boton variante="texto" onClick={() => setAbierto(false)}>Cancelar</Boton></div></form>}
  </section>;
}
