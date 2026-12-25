import { Link } from "react-router-dom";
import { ListaCuotas, TablaPagos } from "../componentes/Cuotas.tsx";
import { fechaLarga, pesos } from "../comun/formato.ts";
import { useDatos } from "../datos/Datos.tsx";

export function ResumenCuotas() {
  const { afiliado, suscripcion: s } = useDatos();
  return <div className="flex flex-wrap items-center justify-between gap-5">
    <p>{afiliado.categorias.nombre}, {pesos(afiliado.categorias.importe_mensual)} por mes.{" "}
      {s?.estado === "activa" ? `Débito automático activado${s.proximo_cobro ? `, próximo cobro el ${fechaLarga(s.proximo_cobro)}` : ""}.`
        : s?.estado === "pausada" ? "Débito automático pausado." : "Pagás cada cuota a mano."}</p>
    <Link to="/cuotas/pagar" className="boton boton-lleno">Pagar o activar débito</Link>
  </div>;
}

export function MisCuotas() {
  return <ListaCuotas cuotas={useDatos().cuotas} pagar />;
}

export function MisPagos() {
  const { pagos, cuotas } = useDatos();
  return <TablaPagos pagos={pagos} cuotas={cuotas} />;
}
