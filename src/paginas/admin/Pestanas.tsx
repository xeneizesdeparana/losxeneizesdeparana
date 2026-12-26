import { NavLink } from "react-router-dom";
import { useCuenta, usePuede } from "../../datos/Datos.tsx";

export function Pestanas() {
  const { pendientes, general } = useCuenta(), puede = usePuede();
  const lista = [
    ["/admin", "Afiliados", true],
    ["/admin/solicitudes", `Solicitudes${pendientes > 0 ? ` (${pendientes})` : ""}`, puede("solicitudes")],
    ["/admin/categorias", "Categorías", puede("categorias", "importes")],
    ["/admin/beneficios", "Beneficios", puede("beneficios")],
    ["/admin/sorteos", "Sorteos", puede("sorteos")],
    ["/admin/social", "Social", puede("noticias")],
    ["/admin/redes", "Redes", puede("noticias")],
    ["/admin/donaciones", "Donaciones", puede("pagos")],
    ["/admin/mercado-pago", "Mercado Pago", puede("mercado_pago")],
    ["/admin/reglas", "Reglas", puede("reglas")],
    ["/admin/cambios", "Cambios", puede("cambios")],
    ["/admin/permisos", "Permisos", general],
    ["/admin/mantenimiento", "Mantenimiento", general],
  ].filter(([, , ver]) => ver) as [string, string, boolean][];
  if (lista.length === 1) return null;
  return <nav aria-label="Administración" className="pestanas mb-8 flex-wrap">
    {lista.map(([a, t]) => <NavLink key={a} to={a} end={a === "/admin"}>{t}</NavLink>)}</nav>;
}
