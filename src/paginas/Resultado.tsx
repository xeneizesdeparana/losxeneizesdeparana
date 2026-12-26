import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { mensaje } from "../comun/errores.ts";
import { mayuscula, periodo, pesos } from "../comun/formato.ts";
import { useDatos } from "../datos/Datos.tsx";
import { consultarDonacion, type EstadoDonacion } from "../servicios/donaciones.ts";
import { consultarPago } from "../servicios/pagos.ts";
import { sincronizarDebito } from "../servicios/suscripciones.ts";
import type { EstadoSuscripcion, ResumenPago } from "../tipos.ts";

const INTENTOS = 10;
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Repite la consulta al backend hasta tener un estado final o agotar los intentos. */
function useConsulta<T>(consultar: () => Promise<T>, terminado: (r: T) => boolean, clave: string) {
  const [r, setR] = useState<{ dato?: T; error?: string; buscando: boolean }>({ buscando: true });
  const { recargar } = useDatos();
  useEffect(() => {
    let vivo = true;
    (async () => {
      for (let i = 1; vivo; i++) {
        try {
          const dato = await consultar();
          if (!vivo) return;
          const listo = terminado(dato) || i >= INTENTOS;
          setR({ dato, buscando: !listo });
          if (listo) return void recargar();
        } catch (e) {
          if (!vivo) return;
          if (i >= 3) return setR((a) => ({ ...a, error: mensaje(e), buscando: false }));
        }
        await esperar(3000);
      }
    })();
    return () => { vivo = false; };
  }, [clave]);
  return r;
}

/** Mercado Pago rechazó el intento, pero el mismo checkout sigue abierto para probar otra vez. */
const noPaso = (x: { estado: string; detalle: string | null }) => x.estado === "creado" && x.detalle === "waiting_retry";

function textoPago(p: ResumenPago, buscando: boolean): [string, string] {
  switch (noPaso(p) ? "rechazado" : p.estado) {
    case "aprobado": return ["Cuota pagada", "Mercado Pago confirmó el pago y la cuota ya figura pagada."];
    case "en_proceso": return ["Pago en proceso", "Mercado Pago lo está acreditando. Si elegiste efectivo, pagá el cupón antes de que venza. La cuota se actualiza sola."];
    case "rechazado": return ["Pago rechazado", "No se cobró nada. Probá con otra tarjeta u otro medio de pago."];
    case "cancelado": return ["Pago cancelado", "No se cobró nada. La cuota sigue pendiente."];
    case "creado": return buscando ? ["Confirmando el pago", "Estamos consultando a Mercado Pago. No cierres esta pantalla."] : ["El pago no se completó", "Mercado Pago no registra un pago para esta cuota. Si lo hiciste recién, revisá tus cuotas en unos minutos."];
    case "duplicado": return ["Esta cuota ya estaba pagada", "Recibimos un segundo pago. La administración tiene que devolverlo."];
    case "observado": return ["Pago en revisión", "Recibimos el pago, pero no coincide con lo esperado. La administración lo va a revisar."];
    default: return ["Pago devuelto", "El dinero volvió a tu medio de pago. La cuota sigue pendiente."];
  }
}

export function ResultadoPago() {
  const { id = "" } = useParams();
  const { dato: p, error, buscando } = useConsulta(() => consultarPago(id), (x) => x.estado !== "creado" || noPaso(x), id);
  const [titulo, texto] = error ? ["No pudimos consultar el pago", error] : p ? textoPago(p, buscando) : ["Confirmando el pago", "Estamos consultando a Mercado Pago."];
  const impaga = p && ["rechazado", "cancelado", "creado", "reintegrado"].includes(p.estado) && !buscando;
  return <div className="max-w-xl pt-4" aria-live="polite" aria-busy={buscando}>
    <div><h1 className="titulo text-5xl text-acento sm:text-6xl">{titulo}</h1>
      {p && <p className="mt-3 font-semibold">{mayuscula(periodo(p.mes, p.anio))}, {pesos(p.importe)}</p>}
      <p className="mt-2">{texto}</p></div>
    <div className="mt-8 flex flex-wrap gap-3">
      {impaga && <Link className="boton boton-lleno" to={`/cuotas/pagar?cuota=${p.cuota_id}`}>Intentar de nuevo</Link>}
      <Link className={`boton ${impaga ? "boton-linea" : "boton-lleno"}`} to="/cuotas">Ver mis cuotas</Link>
    </div>
  </div>;
}

function textoDonacion(d: EstadoDonacion, buscando: boolean): [string, string] {
  switch (noPaso(d) ? "rechazado" : d.estado) {
    case "aprobado": return ["Gracias por donar", "Mercado Pago confirmó tu donación a la peña."];
    case "en_proceso": return ["Donación en proceso", "Mercado Pago la está acreditando. Si elegiste efectivo, pagá el cupón antes de que venza."];
    case "rechazado": return ["La donación no pasó", "No se cobró nada. Podés probar con otro medio de pago u otro monto."];
    case "cancelado": return ["Donación cancelada", "No se cobró nada."];
    case "creado": return buscando ? ["Confirmando la donación", "Estamos consultando a Mercado Pago. No cierres esta pantalla."] : ["La donación no se completó", "Mercado Pago no registra el pago. Si lo hiciste recién, se va a confirmar solo en unos minutos."];
    case "observado": return ["Donación en revisión", "Recibimos el pago, pero no coincide con el monto elegido. La administración lo va a revisar."];
    default: return ["Donación devuelta", "El dinero volvió a tu medio de pago."];
  }
}

export function ResultadoDonacion() {
  const { id = "" } = useParams();
  const { dato: d, error, buscando } = useConsulta(() => consultarDonacion(id), (x) => x.estado !== "creado" || noPaso(x), id);
  const [titulo, texto] = error ? ["No pudimos consultar la donación", error] : d ? textoDonacion(d, buscando) : ["Confirmando la donación", "Estamos consultando a Mercado Pago."];
  return <div className="max-w-xl pt-4" aria-live="polite" aria-busy={buscando}>
    <h1 className="titulo text-5xl text-acento sm:text-6xl">{titulo}</h1>
    {d && <p className="mt-3 font-semibold wrap-anywhere">{pesos(d.importe)}, {d.noticia}</p>}
    <p className="mt-2">{texto}</p>
    <div className="mt-8"><Link to="/social" className="boton boton-lleno">Volver a Social</Link></div>
  </div>;
}

export function ResultadoDebito() {
  const { dato, error, buscando } = useConsulta(sincronizarDebito, (x) => x.estado !== "pendiente", "debito");
  const textos: Record<EstadoSuscripcion | "nada", [string, string]> = {
    activa: ["Débito automático activado", "Mercado Pago autorizó tu medio de pago. Cada cobro confirmado aparece en tus cuotas."],
    pendiente: buscando ? ["Confirmando la adhesión", "Estamos consultando a Mercado Pago. No cierres esta pantalla."] : ["Falta autorizar el medio de pago", "La adhesión quedó sin terminar y no se cobró nada. Podés retomarla cuando quieras."],
    pausada: ["El débito está pausado", "No se van a generar cobros mientras siga así."],
    cancelada: ["El débito no está activo", "La adhesión se canceló y no se va a cobrar nada."],
    nada: ["No hay una adhesión en curso", "Podés activar el débito automático desde Cuotas."],
  };
  const [titulo, texto] = error ? ["No pudimos consultar la adhesión", error] : dato ? textos[dato.estado ?? "nada"] : ["Confirmando la adhesión", "Estamos consultando a Mercado Pago."];
  return <div className="max-w-xl pt-4" aria-live="polite" aria-busy={buscando}>
    <h1 className="titulo text-5xl text-acento sm:text-6xl">{titulo}</h1><p className="mt-4">{texto}</p>
    <div className="mt-8 flex flex-wrap gap-3"><Link to="/cuotas" className="boton boton-lleno">Ver mis cuotas</Link></div>
  </div>;
}
