import { type FormEvent, useCallback, useEffect, useState } from "react";
import { urlApp } from "../../comun/config.ts";
import { fechaConDia, fechaCorta, hoy } from "../../comun/formato.ts";
import { Area, Aviso, Boton, Campo, Confirmar } from "../../componentes/Basicos.tsx";
import { useAccion } from "../../datos/accion.ts";
import { Anuncio } from "../../mantenimiento/Anuncio.tsx";
import { useEstadoApp } from "../../mantenimiento/Puerta.tsx";
import { type AjustesEstado, guardarAviso, guardarMantenimiento, leerAjustesEstado } from "../../servicios/estado.ts";
import { Pestanas } from "./Pestanas.tsx";

type Props = { d: AjustesEstado; leer: () => Promise<void> };

export function PanelMantenimiento() {
  const { actualizar } = useEstadoApp();
  const [d, setD] = useState<AjustesEstado>(), [fallo, setFallo] = useState(false);
  const leer = useCallback(async () => {
    try { setD(await leerAjustesEstado()); setFallo(false); } catch { setFallo(true); }
  }, []);
  useEffect(() => { leer(); }, [leer]);
  const alGuardar = async () => { await Promise.all([leer(), actualizar()]); };
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    {fallo && <Aviso>No pudimos cargar esta sección. Revisá tu conexión y volvé a entrar.</Aviso>}
    {d && <div className="grid max-w-3xl gap-6"><Generador d={d} leer={alGuardar} /><Cierre d={d} leer={alGuardar} /></div>}
  </div>;
}

function Cierre({ d, leer }: Props) {
  const { ocupado, error, listo, hacer } = useAccion(), [pregunta, setPregunta] = useState(false);
  const [titulo, setTitulo] = useState(d.mantenimiento_titulo), [texto, setTexto] = useState(d.mantenimiento_texto);
  const datos = { titulo: titulo.trim(), texto: texto.trim() }, completo = Boolean(datos.titulo && datos.texto);
  const cambio = datos.titulo !== d.mantenimiento_titulo || datos.texto !== d.mantenimiento_texto;
  const guardar = (activo: boolean, aviso: string) => hacer(async () => { await guardarMantenimiento({ ...datos, activo }); setPregunta(false); await leer(); }, aviso);
  return <section className="hoja" aria-labelledby="t-cierre">
    <div><h2 id="t-cierre" className="titulo text-3xl">Pantalla de mantenimiento</h2>
      <p className="mt-2"><span className={`marca ${d.mantenimiento ? "m-vencida" : "m-pagada"}`}>{d.mantenimiento ? "App cerrada" : "App abierta"}</span></p></div>
    <p>Al activarla, todos ven este mensaje con la cancha de fondo y nadie puede entrar, salvo vos. Si se te cierra la sesión, ingresá por <strong className="wrap-anywhere">{urlApp}#/general</strong></p>
    <Campo etiqueta="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={60} />
    <Area etiqueta="Mensaje" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={600} />
    {error && <Aviso>{error}</Aviso>}{listo && <Aviso tipo="info">{listo}</Aviso>}
    {pregunta ? <Confirmar pregunta="¿Cerrar la app?" detalle="Quien la esté usando sale en menos de un minuto. Las cuotas, los débitos y los pagos ya hechos se siguen registrando." boton="Activar mantenimiento" ocupado={ocupado}
      aceptar={() => guardar(true, "La app quedó en mantenimiento.")} cancelar={() => setPregunta(false)} />
      : <div className="flex flex-wrap gap-3">
        {d.mantenimiento ? <Boton ocupado={ocupado} disabled={!completo} onClick={() => guardar(false, "La app ya está abierta para todos.")}>Abrir la app</Boton>
          : <Boton disabled={!completo} onClick={() => setPregunta(true)}>Activar mantenimiento</Boton>}
        {cambio && <Boton variante="linea" ocupado={ocupado} disabled={!completo} onClick={() => guardar(d.mantenimiento, "Guardamos el mensaje.")}>Guardar mensaje</Boton>}</div>}
  </section>;
}

const masDias = (n: number) => { const f = new Date(`${hoy().iso}T12:00:00Z`); f.setUTCDate(f.getUTCDate() + n); return f.toISOString().slice(0, 10); };

function Generador({ d, leer }: Props) {
  const { ocupado, error, listo, hacer } = useAccion(), [previa, setPrevia] = useState(false);
  const [titulo, setTitulo] = useState(d.aviso_titulo), [texto, setTexto] = useState(d.aviso_texto);
  const [desde, setDesde] = useState(d.aviso_desde ?? hoy().iso), [hasta, setHasta] = useState(d.aviso_hasta ?? masDias(7));
  const [dia, setDia] = useState(""), [de, setDe] = useState(""), [a, setA] = useState("");
  const datos = { titulo: titulo.trim(), texto: texto.trim(), desde, hasta };
  const vencido = Boolean(d.aviso_hasta && d.aviso_hasta < hoy().iso), futuro = Boolean(d.aviso_desde && d.aviso_desde > hoy().iso);
  const estado = !d.aviso_activo ? "Sin mostrar" : vencido ? "Ya terminó" : futuro ? `Empieza el ${fechaCorta(d.aviso_desde!)}` : `Se muestra hasta el ${fechaCorta(d.aviso_hasta!)}`;
  function armar() {
    const horario = de && a ? `, de ${de} a ${a}` : de ? `, desde las ${de}` : "";
    setTitulo("Mantenimiento programado");
    setTexto(`El ${fechaConDia(dia)}${horario}, la app va a estar en mantenimiento.\n\nDurante ese tiempo no vas a poder entrar ni pagar cuotas. Si tenés algo pendiente, hacelo antes.`);
    if (desde > dia) setDesde(hoy().iso);
    setHasta(dia);
  }
  function mostrar(e: FormEvent) {
    e.preventDefault();
    hacer(async () => { await guardarAviso({ ...datos, activo: true }); await leer(); }, "Listo. Cada persona lo ve una vez al entrar.");
  }
  return <section className="hoja" aria-labelledby="t-generador">
    <div><h2 id="t-generador" className="titulo text-3xl">Aviso en pantalla</h2>
      <p className="mt-2"><span className={`marca ${d.aviso_activo && !vencido ? "m-pagada" : ""}`}>{estado}</span></p></div>
    <p>Un pop-up que aparece al entrar a la app. Cada persona lo ve una vez en cada dispositivo. Si cambiás el título o el texto, vuelve a salir.</p>
    <fieldset className="grid gap-4 border-y border-linea py-5"><legend className="sr-only">Armar un aviso de mantenimiento</legend>
      <p className="font-semibold">¿Es por un mantenimiento? Elegí cuándo y te armamos el texto.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo etiqueta="Día" type="date" min={hoy().iso} max="2099-12-31" value={dia} onChange={(e) => setDia(e.target.value)} />
        <Campo etiqueta="Desde las" type="time" value={de} onChange={(e) => setDe(e.target.value)} />
        <Campo etiqueta="Hasta las" type="time" value={a} onChange={(e) => setA(e.target.value)} /></div>
      <Boton variante="linea" disabled={!dia || dia < hoy().iso} onClick={armar}>Armar el texto</Boton></fieldset>
    <form onSubmit={mostrar} className="grid gap-5">
      <Campo etiqueta="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={60} required />
      <Area etiqueta="Texto" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={600} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Se muestra desde" type="date" max={hasta} value={desde} onChange={(e) => setDesde(e.target.value)} required />
        <Campo etiqueta="Hasta" type="date" min={desde > hoy().iso ? desde : hoy().iso} value={hasta} onChange={(e) => setHasta(e.target.value)} required ayuda="Ese día todavía se ve." /></div>
      {error && <Aviso>{error}</Aviso>}{listo && <Aviso tipo="info">{listo}</Aviso>}
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" ocupado={ocupado}>{d.aviso_activo && !vencido ? "Guardar cambios" : "Mostrar aviso"}</Boton>
        <Boton variante="linea" disabled={!datos.titulo || !datos.texto} onClick={() => setPrevia(true)}>Ver cómo queda</Boton>
        {d.aviso_activo && <Boton variante="texto" ocupado={ocupado} onClick={() => hacer(async () => { await guardarAviso({ titulo: d.aviso_titulo, texto: d.aviso_texto, desde: d.aviso_desde!, hasta: d.aviso_hasta!, activo: false }); await leer(); }, "El aviso ya no se muestra.")}>Dejar de mostrar</Boton>}</div>
    </form>
    {previa && <Anuncio titulo={datos.titulo} texto={datos.texto} cerrar={() => setPrevia(false)} />}
  </section>;
}
