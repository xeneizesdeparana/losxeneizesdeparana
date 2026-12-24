import { type FormEvent, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { mensaje } from "../comun/errores.ts";
import { fechaLarga, hoy, mayuscula, MESES, periodo, pesos } from "../comun/formato.ts";
import { Aviso, Boton, Campo } from "../componentes/Basicos.tsx";
import { detalleCuota } from "../componentes/Cuotas.tsx";
import { useDatos } from "../datos/Datos.tsx";
import { pagarCuota } from "../servicios/pagos.ts";
import { adherirDebito, cancelarDebito } from "../servicios/suscripciones.ts";

export function Pagar() {
  return <div>
    <Link to="/cuotas" className="enlace">Volver a cuotas</Link>
    <h1 className="titulo mt-3 text-4xl sm:text-5xl">Pagar</h1>
    <div className="mt-8 grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-start"><PagoManual /><Debito /></div>
  </div>;
}

function PagoManual() {
  const { cuotas, pagos, suscripcion } = useDatos();
  const [params] = useSearchParams();
  const impagas = cuotas.filter((c) => !["pagada", "anulada"].includes(c.estado));
  const [id, setId] = useState(params.get("cuota") ?? impagas[0]?.id);
  const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  const cuota = impagas.find((c) => c.id === id) ?? impagas[0];
  const enCurso = cuota && pagos.find((p) => p.cuota_id === cuota.id && p.estado === "en_proceso");
  const fallido = cuota && pagos.find((p) => p.cuota_id === cuota.id && p.modalidad === "suscripcion" && p.estado === "rechazado");

  async function pagar(reiniciar = false) {
    setOcupado(true); setError("");
    try { await pagarCuota(cuota.id, reiniciar); } catch (e) { setError(mensaje(e)); setOcupado(false); }
  }

  return <section aria-labelledby="t-manual" className="hoja">
    <h2 id="t-manual" className="titulo text-2xl">Pagar cuota manualmente</h2>
    {!cuota ? <p>Estás al día. Cuando se emita la próxima cuota vas a poder pagarla desde acá.</p> : <>
      <p>Elegí el mes y pagalo una sola vez con tarjeta, dinero en Mercado Pago o efectivo.</p>
      <fieldset className="grid gap-2"><legend className="sr-only">Mes a pagar</legend>
        {impagas.map((c) => <label key={c.id} className="opcion">
          <input type="radio" name="cuota" checked={c.id === cuota.id} onChange={() => { setId(c.id); setError(""); }} />
          <span className="grow font-semibold">{mayuscula(periodo(c.periodo_mes, c.periodo_anio))}
            <span className="block text-sm font-normal">{detalleCuota(c)}</span></span>
          <span className="font-bold tabular-nums">{pesos(c.importe)}</span>
        </label>)}
      </fieldset>
      {fallido && !enCurso && <Aviso tipo="info">El débito automático de este mes no pasó.{fallido.reintentara ? " Mercado Pago va a volver a intentarlo. Si pagás ahora y ese intento se cobra, queda para el mes siguiente." : " Podés pagarlo desde acá."}</Aviso>}
      {!fallido && suscripcion?.estado === "activa" && !enCurso && <Aviso tipo="info">Tenés el débito automático activado. Si pagás este mes a mano, el próximo débito cubre el mes siguiente.</Aviso>}
      {error && <Aviso>{error}</Aviso>}
      {!enCurso ? <Boton ocupado={ocupado} onClick={() => pagar()} data-mp-checkout-cta="checkout-pro">{ocupado ? "Abriendo Mercado Pago" : `Pagar ${pesos(cuota.importe)} con Mercado Pago`}</Boton>
        : enCurso.modalidad === "suscripcion" ? <Aviso tipo="info">El débito automático de este mes se está procesando.</Aviso>
        : <><Aviso tipo="info">Hay un pago acreditándose. Si elegiste efectivo y preferís otro medio, podés empezar de nuevo: el cupón anterior se anula.</Aviso>
          <Boton variante="linea" ocupado={ocupado} onClick={() => pagar(true)}>Pagar con otro medio</Boton></>}
    </>}
  </section>;
}

function Debito() {
  const { afiliado, suscripcion: s, recargar } = useDatos();
  const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), [baja, setBaja] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  const viva = s && s.estado !== "pendiente";

  async function adherir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email"));
    setOcupado(true); setError("");
    try { await adherirDebito(email); } catch (x) { setError(mensaje(x)); setOcupado(false); }
  }
  async function cancelar() {
    setOcupado(true); setError("");
    try { await cancelarDebito(); setBaja(true); await recargar(); } catch (x) { setError(mensaje(x)); }
    setOcupado(false);
    dialogo.current?.close();
  }

  return <section aria-labelledby="t-debito" className="hoja hoja-borde">
    <h2 id="t-debito" className="titulo text-2xl">Débito automático mensual</h2>
    {viva ? <>
      <p>{s.estado === "activa" ? "Está activado. " : "Está pausado y no se va a cobrar. Podés pagar tus cuotas a mano. "}
        {s.estado === "activa" && s.proximo_cobro && <>El próximo cobro es de <strong>{pesos(s.importe)}</strong> el {fechaLarga(s.proximo_cobro)}.</>}</p>
      <p className="wrap-anywhere">Cuenta de Mercado Pago: {s.email_pagador}</p>
      {error && <Aviso>{error}</Aviso>}
      <Boton variante="linea" onClick={() => dialogo.current?.showModal()}>Cancelar el débito</Boton>
      <dialog ref={dialogo} aria-labelledby="t-baja" className="dialogo">
        <h3 id="t-baja" className="titulo text-xl">¿Cancelar el débito automático?</h3>
        <p>No se generan cobros nuevos y tus pagos anteriores quedan registrados. Desde ese momento pagás cada cuota a mano. Podés volver a activarlo cuando quieras.</p>
        <div className="flex flex-wrap gap-3">
          <Boton ocupado={ocupado} onClick={cancelar}>{ocupado ? "Cancelando" : "Cancelar el débito"}</Boton>
          <Boton variante="texto" onClick={() => dialogo.current?.close()}>Mantenerlo</Boton>
        </div>
      </dialog>
    </> : <>
      {baja && <Aviso tipo="info">Cancelaste el débito automático.</Aviso>}
      {s && <Aviso tipo="info">Empezaste la adhesión pero falta autorizar el medio de pago. Podés retomarla desde acá.</Aviso>}
      <p>Es opcional. Mercado Pago te cobra <strong>{pesos(afiliado.categorias.importe_mensual)}</strong> por mes con tarjeta de crédito, de débito o dinero en tu cuenta, y lo cancelás cuando quieras.</p>
      <p>Si {MESES[hoy().mes - 1]} está impago, se cobra al adherirte. Los meses anteriores se pagan a mano.</p>
      <form onSubmit={adherir} className="grid gap-4">
        <Campo etiqueta="Correo de tu cuenta de Mercado Pago" ayuda="Tiene que ser el mismo con el que ingresás a Mercado Pago. Si no coincide, el pago se rechaza."
          name="email" type="email" required defaultValue={s?.email_pagador ?? afiliado.email} />
        {error && <Aviso>{error}</Aviso>}
        <Boton type="submit" ocupado={ocupado} disabled={afiliado.estado !== "activo"} data-mp-subscription-cta="without-plan-pending">{ocupado ? "Abriendo Mercado Pago" : "Activar débito automático"}</Boton>
      </form>
    </>}
  </section>;
}
