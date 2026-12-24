import { Link } from "react-router-dom";
import { ListaCuotas, TablaPagos } from "../componentes/Cuotas.tsx";
import { fechaLarga, pesos } from "../comun/formato.ts";
import { useDatos } from "../datos/Datos.tsx";

export function Cuotas() {
  const { afiliado, cuotas, pagos, suscripcion: s } = useDatos();
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
    <div className="flex flex-wrap items-end justify-between gap-5">
      <div><h1 className="titulo text-4xl sm:text-5xl">Cuotas</h1>
        <p className="mt-3">{afiliado.categorias.nombre}, {pesos(afiliado.categorias.importe_mensual)} por mes.{" "}
          {s?.estado === "activa" ? `Débito automático activado${s.proximo_cobro ? `, próximo cobro el ${fechaLarga(s.proximo_cobro)}` : ""}.`
            : s?.estado === "pausada" ? "Débito automático pausado." : "Pagás cada cuota a mano."}</p></div>
      <Link to="/cuotas/pagar" className="boton boton-lleno">Pagar o activar débito</Link>
    </div>
    <ListaCuotas cuotas={cuotas} pagar />
    <section aria-labelledby="t-pagos"><h2 id="t-pagos" className="titulo mb-5 text-2xl">Historial de pagos</h2>
      <TablaPagos pagos={pagos} cuotas={cuotas} /></section>
  </div>;
}
