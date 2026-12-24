import { useState } from "react";
import { Link } from "react-router-dom";
import { fechaCorta, fechaLarga, hoy, mayuscula, MESES, periodo, pesos } from "../comun/formato.ts";
import type { Cuota, EstadoCuota, EstadoPago, Pago } from "../tipos.ts";

export const ESTADO_CUOTA: Record<EstadoCuota, string> = { pagada: "Pagada", pendiente: "Pendiente", vencida: "Vencida", en_proceso: "En proceso", anulada: "Anulada" };
const RESULTADO: Record<EstadoPago, string> = {
  creado: "Sin terminar", en_proceso: "En proceso", aprobado: "Aprobado", rechazado: "Rechazado", cancelado: "Cancelado",
  reintegrado: "Devuelto", contracargo: "Desconocido por el titular", duplicado: "Duplicado, a devolver", observado: "En revisión",
};

const MODALIDAD = { manual: "Mercado Pago", suscripcion: "Débito automático", efectivo: "Efectivo", transferencia: "Transferencia" };

export function detalleCuota(c: Cuota) {
  switch (c.estado) {
    case "pagada": return `Pagada el ${fechaLarga(c.fecha_pago!)}`;
    case "vencida": return `Venció el ${fechaLarga(c.fecha_vencimiento)}`;
    case "anulada": return "No hay que pagarla";
    case "en_proceso": return "El pago se está acreditando";
    default: return `Vence el ${fechaLarga(c.fecha_vencimiento)}`;
  }
}

export function Anios({ anios, anio, elegir }: { anios: number[]; anio: number; elegir: (a: number) => void }) {
  return <div className="flex flex-wrap gap-2" role="group" aria-label="Año">
    {anios.map((x) => <button key={x} type="button" aria-pressed={x === anio} className="anio" onClick={() => elegir(x)}>{x}</button>)}
  </div>;
}

export function ListaCuotas({ cuotas, pagar, editar }: { cuotas: Cuota[]; pagar?: boolean; editar?: (c: Cuota) => void }) {
  const anios = [...new Set([...cuotas.map((c) => c.periodo_anio), hoy().anio])].sort((x, y) => y - x);
  const [anio, setAnio] = useState(anios[0]);
  const lista = cuotas.filter((c) => c.periodo_anio === anio).reverse();
  return <div className="grid gap-4">
    {anios.length > 1 && <Anios anios={anios} anio={anio} elegir={setAnio} />}
    {lista.length === 0 ? <p>No hay cuotas emitidas en {anio}.</p> : <ul className="renglones">
      {lista.map((c) => <li key={c.id}>
        <span className="grow"><strong>{mayuscula(MESES[c.periodo_mes - 1])}</strong><span className="block text-[.95rem]">{detalleCuota(c)}</span></span>
        <span className="w-20 shrink-0 text-right tabular-nums">{pesos(c.importe)}</span>
        <span className="w-26 shrink-0 text-right">{pagar && !["pagada", "anulada"].includes(c.estado)
          ? <Link className="enlace font-semibold" to={`/cuotas/pagar?cuota=${c.id}`}>{c.estado === "en_proceso" ? "Ver pago" : "Pagar"}</Link>
          : <span className={`marca m-${c.estado}`}>{ESTADO_CUOTA[c.estado]}</span>}
          {editar && !["pagada", "en_proceso"].includes(c.estado) && <button type="button" className="enlace ml-auto block cursor-pointer" aria-label={`Editar la cuota de ${periodo(c.periodo_mes, c.periodo_anio)}`} onClick={() => editar(c)}>Editar</button>}</span>
      </li>)}
    </ul>}
  </div>;
}

export function TablaPagos({ pagos, cuotas, deshacer }: { pagos: Pago[]; cuotas: Cuota[]; deshacer?: (p: Pago) => void }) {
  const porId = new Map(cuotas.map((c) => [c.id, c]));
  if (pagos.length === 0) return <p>Todavía no hay pagos registrados.</p>;
  return <table className="movimientos">
    <thead><tr><th>Fecha</th><th>Período</th><th>Modalidad</th><th>Resultado</th><th>Importe</th></tr></thead>
    <tbody>{pagos.map((p) => {
      const c = porId.get(p.cuota_id);
      return <tr key={p.id}>
        <td data-t="Fecha">{fechaCorta(p.fecha_confirmacion ?? p.fecha_creacion)}</td>
        <td data-t="Período" className="font-semibold">{c ? mayuscula(periodo(c.periodo_mes, c.periodo_anio)) : ""}</td>
        <td data-t="Modalidad">{MODALIDAD[p.modalidad]}</td>
        <td data-t="Resultado"><span className={`marca r-${p.estado}`}>{RESULTADO[p.estado]}</span>
          {p.reintentara && <span className="block text-sm">Se va a reintentar</span>}
          {p.identificador_pago && p.estado === "aprobado" && <span className="block text-sm break-all">Operación {p.identificador_pago}</span>}
          {deshacer && p.estado === "aprobado" && (p.modalidad === "efectivo" || p.modalidad === "transferencia")
            && <button type="button" className="enlace block cursor-pointer" onClick={() => deshacer(p)}>Deshacer</button>}</td>
        <td data-t="Importe" className="font-bold tabular-nums">{pesos(p.importe)}</td>
      </tr>;
    })}</tbody>
  </table>;
}
