import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { fechaLarga } from "../../comun/formato.ts";
import { Aviso, Boton, Espera } from "../../componentes/Basicos.tsx";
import { useAccion } from "../../datos/accion.ts";
import { conectarMercadoPago, desconectarMercadoPago, type EstadoConexion, estadoMercadoPago } from "../../servicios/conexion.ts";
import { Pestanas } from "./Pestanas.tsx";

const REGRESO: Record<string, string> = {
  cancelado: "No se conectó: la autorización se canceló en Mercado Pago.",
  vencido: "Ese intento ya no sirve. Empezá de nuevo desde acá.",
  cuenta_distinta: "Autorizaste otra cuenta, pero la actual tiene débitos activos o pagos en curso. Sigue conectada la de antes. Si querías renovar el permiso, entrá en Mercado Pago con esa misma cuenta.",
  error: "Mercado Pago no terminó la conexión. Esperá unos minutos y volvé a intentar.",
};

export function PanelMercadoPago() {
  const [q] = useSearchParams(), regreso = q.get("r");
  const [e, setE] = useState<EstadoConexion>(), [fallo, setFallo] = useState(false), [quitar, setQuitar] = useState(false);
  const { ocupado, error, hacer } = useAccion();
  const leer = useCallback(async () => {
    try { setE(await estadoMercadoPago()); setFallo(false); } catch { setFallo(true); }
  }, []);
  useEffect(() => { leer(); }, [leer]);
  const c = e?.conexion;

  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    <div className="grid max-w-2xl gap-6">
      {regreso && REGRESO[regreso] && <Aviso>{REGRESO[regreso]}</Aviso>}
      {regreso === "ok" && c && !c.caida && <Aviso tipo="info">Listo, la cuenta quedó conectada.</Aviso>}
      {fallo && <Aviso>No pudimos consultar la conexión. Revisá tu internet y volvé a entrar.</Aviso>}
      {!e && !fallo && <Espera texto="Consultando a Mercado Pago" />}
      {e?.modo_prueba && <Aviso tipo="info"><strong>Modo de prueba.</strong> Los pagos de la app no mueven dinero real, aunque las cuotas figuren pagadas. No la uses para cobrar hasta que se desactive.</Aviso>}
      {e && <section className="hoja" aria-labelledby="t-mp">
        <h2 id="t-mp" className="titulo text-3xl">{c ? "Cuenta donde se cobra" : "Todavía no hay una cuenta conectada"}</h2>
        {c ? <>
          <dl className="ficha">
            <div className="col-span-full"><dt>Cuenta</dt><dd className="wrap-anywhere">{c.nombre || "Sin nombre"}</dd><dd className="chica">N.º {c.cuenta} en Mercado Pago</dd></div>
            <div><dt>Estado</dt><dd>{c.caida ? "Hay que volver a conectarla" : "Conectada"}</dd>{c.prueba && <dd className="chica">Es una cuenta de prueba</dd>}</div>
            <div><dt>Desde</dt><dd>{fechaLarga(c.desde)}</dd>{c.por && <dd className="chica">La conectó {c.por}</dd>}</div>
          </dl>
          {c.caida && <Aviso>Mercado Pago ya no acepta el permiso. Pasa si se cambió la contraseña de la cuenta o se quitó la autorización. Hasta que se conecte de nuevo, nadie puede pagar por la app.</Aviso>}
        </> : <p>Mientras tanto, los afiliados no pueden pagar por la app. Los pagos en efectivo y por transferencia se siguen registrando a mano.</p>}
        {e.puede_conectar && !e.configurada && <Aviso tipo="info">Falta un paso de la administración general: registrar la app en Mercado Pago. Avisale para poder conectar la cuenta.</Aviso>}
        {e.puede_conectar && e.configurada && (!c || c.caida) && <p>Vas a pasar a la página de Mercado Pago. Entrá con la cuenta de la peña y autorizá la conexión. Tu correo y tu contraseña los escribís solo ahí: la app nunca los ve.</p>}
        {!e.puede_conectar && <p>{e.configurada ? "La conecta quien tenga habilitado el bloque Mercado Pago, con su propia cuenta. Lo habilitás en Permisos."
          : "Antes de que alguien pueda conectarla, tenés que registrar la app en Mercado Pago y cargar sus datos en Supabase. Se hace una sola vez."}</p>}
        {error && <Aviso>{error}</Aviso>}
        <div className="flex flex-wrap gap-3">
          {e.puede_conectar && e.configurada && <Boton variante={c && !c.caida ? "linea" : undefined} ocupado={ocupado} onClick={() => hacer(conectarMercadoPago)}>
            {ocupado ? "Un momento" : c ? "Volver a conectar" : "Conectar Mercado Pago"}</Boton>}
          {c && !quitar && <Boton variante="texto" onClick={() => setQuitar(true)}>Desconectar</Boton>}
        </div>
        {c && quitar && <div className="grid gap-3 border-t-2 border-linea pt-5">
          <p><strong>¿Desconectar esta cuenta?</strong> Los afiliados no van a poder pagar por la app hasta que se conecte otra. Los pagos ya hechos no cambian.</p>
          <div className="flex flex-wrap gap-3">
            <Boton ocupado={ocupado} onClick={() => hacer(async () => { await desconectarMercadoPago(); setQuitar(false); await leer(); })}>Desconectar</Boton>
            <Boton variante="texto" onClick={() => setQuitar(false)}>Cancelar</Boton></div>
        </div>}
      </section>}
    </div>
  </div>;
}
