import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { mensaje } from "../../comun/errores.ts";
import { fechaCorta, fechaLarga, hoy, mayuscula, MESES, numeroSocio, periodo, pesos } from "../../comun/formato.ts";
import { Aviso, Boton, Campo, Selector, Tilde } from "../../componentes/Basicos.tsx";
import { ListaCuotas, TablaPagos } from "../../componentes/Cuotas.tsx";
import { Foto, FotoEditable } from "../../componentes/Foto.tsx";
import { CAMPOS_CONTACTO, CAMPOS_IDENTIDAD, CamposPersonales, leerCampos } from "../../componentes/Personales.tsx";
import { ListaCambios } from "../../componentes/ListaCambios.tsx";
import { useAccion } from "../../datos/accion.ts";
import { type FichaCompleta, leerFicha, leerReglas } from "../../datos/consultas.ts";
import { useCuenta, usePuede } from "../../datos/Datos.tsx";
import { actualizarAfiliado, agregarCuota, deshacerPago, editarCuota, quitarFicha, registrarPago } from "../../servicios/administracion.ts";
import { guardarPersonales } from "../../servicios/perfil.ts";
import { supabase } from "../../servicios/supabase.ts";
import type { Afiliado, Categoria, Cuota, EstadoAfiliado, Pago, Personales, Reglas } from "../../tipos.ts";

type Datos = { ficha: FichaCompleta | null; categorias: Categoria[]; reglas: Reglas };

export function DetalleAfiliado() {
  const { id = "" } = useParams();
  const { recargar, general } = useCuenta(), puede = usePuede(), ir = useNavigate();
  const [datos, setDatos] = useState<Datos>(), [version, setVersion] = useState(0), [error, setError] = useState("");
  const [cuota, setCuota] = useState<Cuota>(), [pago, setPago] = useState<Pago>(), [quitar, setQuitar] = useState(false);
  const leer = useCallback(async () => {
    try {
      const [ficha, r] = await Promise.all([leerFicha("id", id), leerReglas()]);
      setDatos({ ficha, ...r }); setVersion((v) => v + 1); setError("");
    } catch (e) { setError(mensaje(e)); }
  }, [id]);
  useEffect(() => { leer(); }, [leer]);
  // La ficha editada puede ser la propia: también se refresca el resto de la app.
  const cambio = async () => { setCuota(undefined); setPago(undefined); await Promise.all([leer(), recargar()]); };

  const volver = <Link to="/admin" className="enlace">Volver a afiliados</Link>;
  if (error) return <div className="grid gap-5">{volver}<Aviso>{error}</Aviso></div>;
  if (!datos) return volver;
  if (!datos.ficha) return <div className="grid gap-5">{volver}<p>No encontramos esa ficha.</p></div>;
  const { afiliado: a, cuotas, pagos, suscripcion: s } = datos.ficha;
  const vencidas = cuotas.filter((c) => c.estado === "vencida");
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
    <div>{volver}
      <div className="mt-3 flex items-start gap-5 sm:gap-8">{puede("fichas") ? <FotoEditable a={a} className="w-24 sm:w-36" guardar={async (foto) => { await actualizarAfiliado(a.id, { foto }); await cambio(); }} /> : <Foto a={a} className="w-24 sm:w-36" />}<div className="min-w-0">
      <h1 className="titulo text-3xl wrap-anywhere sm:text-5xl">{a.nombre} {a.apellido}</h1>
      <p className="mt-3 wrap-anywhere">N.º {numeroSocio(a.numero_afiliado)}, {a.email}</p>
      <p className="mt-1">{vencidas.length === 0 ? "No tiene cuotas vencidas." : <strong>Debe {pesos(vencidas.reduce((t, c) => t + Number(c.importe), 0))} por {vencidas.length === 1 ? "1 cuota vencida" : `${vencidas.length} cuotas vencidas`}.</strong>}{" "}
        {s?.estado === "activa" ? `Tiene débito automático${s.proximo_cobro ? `, próximo cobro el ${fechaLarga(s.proximo_cobro)}` : ""}.` : s?.estado === "pausada" ? "Su débito automático está pausado." : "No usa débito automático."}</p>
      {a.proxima && <p className="mt-1">Pasa a <strong>{a.proxima.nombre}</strong> desde el {fechaLarga(a.categoria_proxima_desde!)}.</p>}</div></div></div>
    {puede("fichas", "vencimientos") ? <Edicion key={`e${version}`} datos={datos} alGuardar={cambio} /> : <Resumen a={a} general={datos.reglas.dia_vencimiento} />}
    {puede("fichas") && <EdicionPersonales key={`d${version}`} afiliado={a.id} p={datos.ficha.personales} alGuardar={cambio} />}
    <section aria-labelledby="t-c"><h2 id="t-c" className="titulo mb-5 text-2xl">Cuotas</h2>
      <ListaCuotas cuotas={cuotas} editar={puede("pagos", "vencimientos", "cuotas") ? setCuota : undefined} />{puede("cuotas") && <Agregar afiliado={a.id} alGuardar={cambio} />}</section>
    <section aria-labelledby="t-p"><h2 id="t-p" className="titulo mb-5 text-2xl">Pagos</h2><TablaPagos pagos={pagos} cuotas={cuotas} deshacer={puede("pagos") ? setPago : undefined} /></section>
    {puede("cambios") && <section aria-labelledby="t-h"><h2 id="t-h" className="titulo mb-5 text-2xl">Cambios</h2><ListaCambios key={`h${version}`} afiliado={a.id} /></section>}
    {general && <Boton variante="texto" className="justify-self-start" onClick={() => setQuitar(true)}>Quitar esta ficha</Boton>}
    {cuota && <Dialogo titulo={`Cuota de ${periodo(cuota.periodo_mes, cuota.periodo_anio)}`} cerrar={() => setCuota(undefined)}><EdicionCuota c={cuota} alGuardar={cambio} /></Dialogo>}
    {quitar && <Dialogo titulo="¿Quitar esta ficha?" cerrar={() => setQuitar(false)}><Quitar id={a.id} alTerminar={async () => { await recargar(); ir("/admin"); }} /></Dialogo>}
    {pago && <Dialogo titulo="¿Deshacer este pago?" cerrar={() => setPago(undefined)}><Deshacer p={pago} alGuardar={cambio} /></Dialogo>}
  </div>;
}

/** Avisa mientras se escribe si el número está libre. Igual, la base nunca acepta uno repetido. */
function NumeroAfiliado({ a, disabled, alComprobar }: { a: Afiliado; disabled: boolean; alComprobar: (ocupado: boolean) => void }) {
  const [texto, setTexto] = useState(String(a.numero_afiliado)), [aviso, setAviso] = useState(""), [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    const n = Number(texto), valido = Number.isInteger(n) && n >= 1 && n <= 999_999;
    const mostrar = (t: string, o = false) => { setAviso(t); setOcupado(o); alComprobar(o); };
    if (n === a.numero_afiliado) return mostrar("");
    if (!valido) return mostrar(texto ? "Tiene que ser un número entero entre 1 y 999999." : "");
    let vigente = true;
    mostrar("Comprobando si está libre…");
    const espera = setTimeout(async () => {
      const { data, error } = await supabase.from("afiliados").select("nombre, apellido").eq("numero_afiliado", n).neq("id", a.id).maybeSingle();
      if (!vigente) return;
      if (error) mostrar("No pudimos comprobarlo ahora. Se revisa al guardar.");
      else if (data) mostrar(`El ${numeroSocio(n)} ya es de ${data.nombre} ${data.apellido}.`, true);
      else mostrar(`El ${numeroSocio(n)} está libre.`);
    }, 350);
    return () => { vigente = false; clearTimeout(espera); };
  }, [texto, a.id, a.numero_afiliado, alComprobar]);
  return <div className="grid content-start gap-1.5">
    <Campo etiqueta="Número de afiliado" name="numero" type="number" inputMode="numeric" min="1" max="999999" value={texto} onChange={(e) => setTexto(e.target.value)} required disabled={disabled} aria-invalid={ocupado} />
    <p role="status" className={`text-sm ${ocupado ? "font-semibold text-rojo" : ""}`}>{aviso}</p>
  </div>;
}

function Resumen({ a, general }: { a: Afiliado; general: number }) {
  return <dl className="ficha"><div><dt>Categoría</dt><dd>{a.categorias.nombre}</dd><dd className="chica">{pesos(a.categorias.importe_mensual)} por mes</dd></div>
    <div><dt>Estado</dt><dd>{{ activo: "Activo", suspendido: "Suspendido", baja: "Dado de baja" }[a.estado]}</dd></div>
    <div><dt>Sus cuotas vencen</dt><dd>El día {a.dia_vencimiento ?? general}</dd></div><div><dt>Desde</dt><dd>{fechaCorta(a.fecha_alta)}</dd></div></dl>;
}

function Quitar({ id, alTerminar }: { id: string; alTerminar: () => Promise<void> }) {
  const { ocupado, error, hacer } = useAccion();
  return <><p>Se borran su número, sus cuotas y su ficha, pero no su cuenta. Sirve para una aprobación hecha por error: si ya tiene pagos, no se puede quitar y conviene darla de baja. Queda una copia en Cambios.</p>
    {error && <Aviso>{error}</Aviso>}
    <Boton ocupado={ocupado} onClick={() => hacer(async () => { await quitarFicha(id); await alTerminar(); })}>Quitar ficha</Boton></>;
}

function Dialogo({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="dialogo" aria-label={titulo} onClose={cerrar}>
    <h3 className="titulo text-2xl">{mayuscula(titulo)}</h3>{children}
    <Boton variante="texto" className="justify-self-start" onClick={() => ref.current?.close()}>Cerrar</Boton></dialog>;
}

function Edicion({ datos: { ficha, categorias, reglas }, alGuardar }: { datos: Datos; alGuardar: () => Promise<void> }) {
  const { afiliado: a, suscripcion } = ficha!;
  const [estado, setEstado] = useState<EstadoAfiliado>(a.estado), [cambio, setCambio] = useState(false);
  const { ocupado, error, hacer } = useAccion();
  const [pendiente, setPendiente] = useState(false), [numeroOcupado, setNumeroOcupado] = useState(false), puede = usePuede();
  const datos = puede("fichas"), dia = puede("vencimientos");
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), t = (n: string) => String(f.get(n)).trim();
    hacer(async () => {
      const r = await actualizarAfiliado(a.id, {
        ...(datos && { nombre: t("nombre"), apellido: t("apellido"), email: t("email"), numero_afiliado: Number(t("numero")), fecha_alta: t("fecha_alta"), categoria_id: t("categoria"), estado }),
        ...(dia && { dia_vencimiento: t("dia") ? Number(t("dia")) : null }),
      });
      if (r.debito_ajustado) await alGuardar(); else setPendiente(true);
    });
  }
  return <form onSubmit={guardar} onChange={() => setCambio(true)} className="hoja" aria-label="Datos de la ficha">
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Nombre" name="nombre" defaultValue={a.nombre} maxLength={80} required disabled={!datos} />
      <Campo etiqueta="Apellido" name="apellido" defaultValue={a.apellido} maxLength={80} required disabled={!datos} />
      <Campo etiqueta="Correo de contacto" name="email" type="email" defaultValue={a.email} required disabled={!datos} ayuda="No cambia el correo con el que ingresa a la app." />
      <NumeroAfiliado a={a} disabled={!datos} alComprobar={setNumeroOcupado} />
      <Selector etiqueta="Categoría" name="categoria" defaultValue={a.categoria_id} disabled={!datos}>
        {categorias.filter((c) => c.activa || c.id === a.categoria_id).map((c) => <option key={c.id} value={c.id}>{c.nombre}, {pesos(c.importe_mensual)}</option>)}</Selector>
      <Selector etiqueta="Estado" disabled={!datos} value={estado} onChange={(e) => setEstado(e.target.value as EstadoAfiliado)}>
        <option value="activo">Activo</option><option value="suspendido">Suspendido</option><option value="baja">Dado de baja</option></Selector>
      <Selector etiqueta="Sus cuotas vencen" name="dia" defaultValue={a.dia_vencimiento ?? ""} disabled={!dia}>
        <option value="">El día general ({reglas.dia_vencimiento})</option>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>El día {i + 1}</option>)}</Selector>
      <Campo etiqueta="Fecha de alta" name="fecha_alta" type="date" max={hoy().iso} defaultValue={a.fecha_alta} required disabled={!datos} />
    </div>
    {!datos && <p>Podés cambiar solo el día en que vencen sus cuotas.</p>}
    {datos && <p>{estado === "baja" && a.estado !== "baja" ? `No se le emiten más cuotas${suscripcion ? " y se cancela su débito automático" : ""}. El historial queda guardado.`
      : <>La categoría que elijas acá vale desde ahora y para las próximas cuotas. Las ya emitidas se editan una por una más abajo.{suscripcion && " El día en que Mercado Pago cobra el débito no cambia."}</>}</p>}
    {error && <Aviso>{error}</Aviso>}
    {pendiente && <Aviso>Guardamos el cambio, pero Mercado Pago no respondió. El débito se ajusta solo en la próxima tarea diaria.</Aviso>}
    <Boton type="submit" ocupado={ocupado} disabled={!cambio || numeroOcupado} className="justify-self-start">Guardar cambios</Boton>
  </form>;
}

function EdicionPersonales({ afiliado, p, alGuardar }: { afiliado: string; p: Personales | null; alGuardar: () => Promise<void> }) {
  const { ocupado, error, hacer } = useAccion(), [cambio, setCambio] = useState(false), campos = [...CAMPOS_IDENTIDAD, ...CAMPOS_CONTACTO];
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = leerCampos(new FormData(e.currentTarget), campos);
    hacer(async () => { await guardarPersonales(afiliado, datos); await alGuardar(); });
  }
  return <form onSubmit={guardar} onChange={() => setCambio(true)} className="hoja" aria-labelledby="t-dp">
    <h2 id="t-dp" className="titulo text-3xl">Datos personales</h2>
    <div className="grid gap-4 sm:grid-cols-2"><CamposPersonales campos={campos} valores={p} exigir={false} /></div>
    {error && <Aviso>{error}</Aviso>}
    <Boton type="submit" ocupado={ocupado} disabled={!cambio}>Guardar datos personales</Boton></form>;
}

function EdicionCuota({ c, alGuardar }: { c: Cuota; alGuardar: () => Promise<void> }) {
  const { ocupado, error, hacer } = useAccion();
  const [anulada, setAnulada] = useState(c.anulada), puede = usePuede();
  const ajustar = puede("cuotas"), vence = puede("vencimientos");
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    hacer(async () => { await editarCuota({ cuota_id: c.id, importe: ajustar ? Number(f.get("importe")) : c.importe, fecha_vencimiento: vence ? String(f.get("vence")) : c.fecha_vencimiento, anulada }); await alGuardar(); });
  }
  function cobrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    hacer(async () => { await registrarPago({ cuota_id: c.id, medio: String(f.get("medio")), fecha: String(f.get("fecha")) }); await alGuardar(); });
  }
  return <>
    {(ajustar || vence) && <form onSubmit={guardar} className="grid gap-4">
      <Campo etiqueta="Importe en pesos" name="importe" type="number" inputMode="decimal" min="1" step="0.01" defaultValue={c.importe} required disabled={!ajustar} />
      <Campo etiqueta="Vence el" name="vence" type="date" defaultValue={c.fecha_vencimiento} required disabled={!vence} />
      {ajustar && <Tilde checked={anulada} onChange={(e) => setAnulada(e.target.checked)}>Anular: no hay que pagarla y no cuenta como deuda</Tilde>}
      <Boton type="submit" ocupado={ocupado}>Guardar cuota</Boton>
    </form>}
    {!c.anulada && puede("pagos") && <form onSubmit={cobrar} className="grid gap-4 border-t-2 border-linea pt-5">
      <p className="font-bold">¿Ya la pagó por fuera de la app?</p>
      <div className="grid gap-4 sm:grid-cols-2"><Selector etiqueta="Medio" name="medio"><option value="efectivo">Efectivo</option><option value="transferencia">Transferencia</option></Selector>
        <Campo etiqueta="Fecha del pago" name="fecha" type="date" defaultValue={hoy().iso} max={hoy().iso} required /></div>
      <Boton type="submit" variante="linea" ocupado={ocupado}>Registrar pago de {pesos(c.importe)}</Boton>
    </form>}
    {error && <Aviso>{error}</Aviso>}
  </>;
}

function Deshacer({ p, alGuardar }: { p: Pago; alGuardar: () => Promise<void> }) {
  const { ocupado, error, hacer } = useAccion();
  return <><p>La cuota vuelve a quedar impaga. El pago de {pesos(p.importe)} sigue en el historial como cancelado.</p>{error && <Aviso>{error}</Aviso>}
    <Boton ocupado={ocupado} onClick={() => hacer(async () => { await deshacerPago(p.id); await alGuardar(); })}>Deshacer pago</Boton></>;
}

function Agregar({ afiliado, alGuardar }: { afiliado: string; alGuardar: () => Promise<void> }) {
  const { ocupado, error, hacer } = useAccion(), { mes, anio } = hoy();
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    hacer(async () => { await agregarCuota({ afiliado_id: afiliado, mes: Number(f.get("mes")), anio: Number(f.get("anio")) }); await alGuardar(); });
  }
  return <details className="mt-5"><summary className="cursor-pointer py-2 font-semibold">Agregar una cuota de otro mes</summary>
    <form onSubmit={guardar} className="mt-3 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Selector etiqueta="Mes" name="mes" defaultValue={mes}>{MESES.map((m, i) => <option key={m} value={i + 1}>{mayuscula(m)}</option>)}</Selector>
      <Campo etiqueta="Año" name="anio" type="number" min="2020" max={anio + 1} defaultValue={anio} required />
      <Boton type="submit" variante="linea" ocupado={ocupado}>Agregar cuota</Boton>
    </form>{error && <div className="mt-3"><Aviso>{error}</Aviso></div>}</details>;
}
