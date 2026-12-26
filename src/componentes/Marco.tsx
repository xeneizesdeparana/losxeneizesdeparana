import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { SECCIONES } from "../bloques/distribucion.ts";
import { config } from "../comun/config.ts";
import { useCuenta } from "../datos/Datos.tsx";
import { useEstadoApp } from "../mantenimiento/Puerta.tsx";
import { supabase } from "../servicios/supabase.ts";
import { Cabecera } from "./Cabecera.tsx";
import { BotonModo } from "./Modo.tsx";
import { PieRedes } from "./Redes.tsx";

export function Marco() {
  const { pathname } = useLocation();
  const { ficha, esAdmin, pendientes } = useCuenta(), { mantenimiento } = useEstadoApp();
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  const secciones = [
    ...SECCIONES.filter((s) => s.menu && (ficha || (esAdmin && s.para === "miembros"))).map((s) => [s.ruta, s.titulo, s.menuSoloAncho ? "solo-ancho" : ""]),
    ...(esAdmin ? [["/admin", "Administrar"]] : []),
  ];
  return <div className="flex min-h-dvh flex-col">
    <Cabecera>
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-3">
        <NavLink to="/" className="titulo flex items-center gap-3 text-2xl">
          <img src={`${import.meta.env.BASE_URL}escudo.png`} alt="" width="560" height="454" className="w-14" />{config.pena}</NavLink>
        {secciones.length > 0 && <nav aria-label="Secciones" className="navegacion">
          {secciones.map(([a, t, clase]) => <NavLink key={a} to={a} end={a === "/"} className={clase}>
            <span>{t}{a === "/admin" && pendientes > 0 && <span className="globo" aria-label={`${pendientes} solicitudes pendientes`}>{pendientes}</span>}</span></NavLink>)}
        </nav>}
        <div className="flex shrink-0 items-center gap-1 max-[60rem]:ml-auto"><BotonModo />
          <button type="button" className="enlace min-h-11 cursor-pointer" onClick={() => supabase.auth.signOut({ scope: "local" })}>Salir</button></div>
      </div>
    </Cabecera>
    {mantenimiento && <Link to="/admin/mantenimiento" className="cinta">La app está en mantenimiento. Solo entrás vos. <span className="underline underline-offset-4">Abrirla</span></Link>}
    <main className="contenido grow overflow-x-clip pb-28 has-[+.redes]:pb-14 min-[60rem]:pb-16"><Outlet /></main>
    {!pathname.startsWith("/admin") && <PieRedes conMenu={secciones.length > 0} />}
  </div>;
}
