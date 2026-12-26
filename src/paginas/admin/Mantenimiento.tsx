import { type FormEvent, useCallback, useEffect, useState } from "react";
import { urlApp } from "../../comun/config.ts";
import { diaHora, fechaConDia, fechaHora, hoy } from "../../comun/formato.ts";
import { Area, Aviso, Boton, Campo, Confirmar, Selector } from "../../componentes/Basicos.tsx";
import { Hora } from "../../componentes/Hora.tsx";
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

/** Ahora más unas horas, en pasos de 5 minutos como los que se pueden elegir. */
const enHoras = (n: number) => diaHora(new Date(Math.floor(Date.now() / 300_000) * 300_000 + n * 3_600_000));
const diaSiguiente = (dia: string) => diaHora(new Date(new Date(`${dia}T12:00:00-03:00`).getTime() + 86_400_000)).slice(0, 10);

function DiaHora({ dia, hora, valor, cambiar, min }: { dia: string; hora: string; valor: string; cambiar: (v: string) => void; min?: string }) {
  const [d, h] = valor.split("T");
  return <div className="grid gap-4 sm:grid-cols-2">
    <Campo etiqueta={dia} type="date" min={min} max="2099-12-31" value={d} onChange={(e) => cambiar(`${e.target.value}T${h}`)} required />
    <Hora etiqueta={hora} valor={h} cambiar={(x) => cambiar(`${d}T${x}`)} obligatoria /></div>;
}

type Repite = "una" | "siempre" | "horas" | "dias";
const repeticion = (h: number | null): [Repite, string] => h === null ? ["una", "1"] : h === 0 ? ["siempre", "1"] : h % 24 ? ["horas", String(h)] : ["dias", String(h / 24)];

function Generador({ d, leer }: Props) {
  const { ocupado, error, listo, hacer } = useAccion(), [previa, setPrevia] = useState(false);
  const [titulo, setTitulo] = useState(d.aviso_titulo), [texto, setTexto] = useState(d.aviso_texto);
  const ahora = Date.now(), vencido = Boolean(d.aviso_hasta && Date.parse(d.aviso_hasta) <= ahora), futuro = Boolean(d.aviso_desde && Date.parse(d.aviso_desde) > ahora);
  // Si el último ya terminó, arranca de nuevo: desde ahora y por 24 horas.
  const [desde, setDesde] = useState(() => d.aviso_desde && !vencido ? diaHora(d.aviso_desde) : enHoras(0));
  const [hasta, setHasta] = useState(() => d.aviso_hasta && !vencido ? diaHora(d.aviso_hasta) : enHoras(24));
  const [dia, setDia] = useState(""), [de, setDe] = useState(""), [a, setA] = useState("");
  const [repite, setRepite] = useState(() => repeticion(d.aviso_cada_horas)[0]), [cuantas, setCuantas] = useState(() => repeticion(d.aviso_cada_horas)[1]);
  const cada_horas = repite === "una" ? null : repite === "siempre" ? 0 : Number(cuantas) * (repite === "dias" ? 24 : 1);
  const datos = { titulo: titulo.trim(), texto: texto.trim(), desde, hasta, cada_horas };
  const problema = hasta <= desde ? "El aviso tiene que terminar después de empezar." : hasta <= diaHora(new Date()) ? "La hora en que termina el aviso ya pasó." : "";
  const estado = !d.aviso_activo ? "Sin mostrar" : vencido ? "Ya terminó" : futuro ? `Empieza el ${fechaHora(d.aviso_desde!)}` : `Se muestra hasta el ${fechaHora(d.aviso_hasta!)}`;
  function armar() {
    const horario = de && a ? `, de ${de} a ${a}` : de ? `, desde las ${de}` : "";
    setTitulo("Mantenimiento programado");
    setTexto(`El ${fechaConDia(dia)}${horario}, la app va a estar en mantenimiento.\n\nDurante ese tiempo no vas a poder entrar ni pagar cuotas. Si tenés algo pendiente, hacelo antes.`);
    // Propone mostrarlo desde ahora hasta que termina el mantenimiento. Después se puede cambiar.
    const fin = a ? `${de && a <= de ? diaSiguiente(dia) : dia}T${a}` : `${diaSiguiente(dia)}T00:00`;
    if (desde >= fin) setDesde(enHoras(0));
    setHasta(fin);
  }
  function mostrar(e: FormEvent) {
    e.preventDefault();
    hacer(async () => { await guardarAviso({ ...datos, activo: true }); await leer(); }, "Listo. El aviso ya se muestra a quienes entren.");
  }
  return <section className="hoja" aria-labelledby="t-generador">
    <div><h2 id="t-generador" className="titulo text-3xl">Aviso en pantalla</h2>
      <p className="mt-2"><span className={`marca ${d.aviso_activo && !vencido ? "m-pagada" : ""}`}>{estado}</span></p></div>
    <p>Un pop-up que aparece al entrar a la app. Cada cuenta lo ve por separado, en cada dispositivo que use. Si cambiás el título o el texto, vuelve a salir.</p>
    <fieldset className="grid gap-4 border-y border-linea py-5"><legend className="sr-only">Armar un aviso de mantenimiento</legend>
      <p className="font-semibold">¿Es por un mantenimiento? Elegí cuándo y te armamos el texto.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo etiqueta="Día" type="date" min={hoy().iso} max="2099-12-31" value={dia} onChange={(e) => setDia(e.target.value)} />
        <Hora etiqueta="Desde las" valor={de} cambiar={setDe} />
        <Hora etiqueta="Hasta las" valor={a} cambiar={setA} /></div>
      <Boton variante="linea" disabled={!dia || dia < hoy().iso} onClick={armar}>Armar el texto</Boton></fieldset>
    <form onSubmit={mostrar} className="grid gap-5">
      <Campo etiqueta="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={60} required />
      <Area etiqueta="Texto" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={600} required />
      <fieldset className="grid gap-4 border-t border-linea pt-5"><legend className="sr-only">Cuándo se muestra el pop-up</legend>
        <p><strong>¿Cuándo se muestra el pop-up?</strong> Es aparte del horario del mantenimiento.</p>
        <DiaHora dia="Aparece el día" hora="A las" valor={desde} cambiar={setDesde} />
        <DiaHora dia="Deja de aparecer el día" hora="A las" valor={hasta} cambiar={setHasta} min={hoy().iso} />
        {problema && <Aviso>{problema}</Aviso>}</fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Selector etiqueta="A cada persona se le muestra" value={repite} onChange={(e) => setRepite(e.target.value as Repite)}>
          <option value="una">Una sola vez</option><option value="siempre">Cada vez que entra</option><option value="horas">Cada tantas horas</option><option value="dias">Cada tantos días</option></Selector>
        {(repite === "horas" || repite === "dias") && <Campo etiqueta={repite === "horas" ? "Cada cuántas horas" : "Cada cuántos días"} type="number" inputMode="numeric" min={1} max={repite === "horas" ? 720 : 30} step={1}
          value={cuantas} onChange={(e) => setCuantas(e.target.value)} required ayuda="Se cuentan desde que lo cierra." />}</div>
      {error && <Aviso>{error}</Aviso>}{listo && <Aviso tipo="info">{listo}</Aviso>}
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" ocupado={ocupado} disabled={Boolean(problema)}>{d.aviso_activo && !vencido ? "Guardar cambios" : "Mostrar aviso"}</Boton>
        <Boton variante="linea" disabled={!datos.titulo || !datos.texto} onClick={() => setPrevia(true)}>Ver cómo queda</Boton>
        {d.aviso_activo && <Boton variante="texto" ocupado={ocupado} onClick={() => hacer(async () => { await guardarAviso({ titulo: d.aviso_titulo, texto: d.aviso_texto, desde: diaHora(d.aviso_desde!), hasta: diaHora(d.aviso_hasta!), cada_horas: d.aviso_cada_horas, activo: false }); await leer(); }, "El aviso ya no se muestra.")}>Dejar de mostrar</Boton>}</div>
    </form>
    {previa && <Anuncio titulo={datos.titulo} texto={datos.texto} cerrar={() => setPrevia(false)} />}
  </section>;
}
