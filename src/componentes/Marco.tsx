import { useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { config } from "../comun/config.ts";
import { useCuenta } from "../datos/Datos.tsx";
import { supabase } from "../servicios/supabase.ts";

export function Marco() {
  const { pathname } = useLocation();
  const { ficha, esAdmin, pendientes } = useCuenta();
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  // Cada función nueva de la peña suma acá su sección.
  const secciones = [
    ...(ficha ? [["/", "Inicio"], ["/cuotas", "Cuotas"]] : []),
    ...(ficha || esAdmin ? [["/sorteos", "Sorteos"], ["/social", "Social"]] : []),
    ...(esAdmin ? [["/admin", "Administrar"]] : []),
  ];
  return <div className="flex min-h-dvh flex-col">
    <header className="cabecera bg-azul text-papel">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3">
        <NavLink to="/" className="titulo flex items-center gap-3 text-base leading-tight sm:text-lg">
          <img src={`${import.meta.env.BASE_URL}escudo.png`} alt="" width="560" height="454" className="w-14" />{config.pena}</NavLink>
        {secciones.length > 0 && <nav aria-label="Secciones" className="navegacion">
          {secciones.map(([a, t]) => <NavLink key={a} to={a} end={a === "/"}>
            <span>{t}{a === "/admin" && pendientes > 0 && <span className="ml-2 bg-oro px-1.5 text-azul" aria-label={`${pendientes} solicitudes pendientes`}>{pendientes}</span>}</span></NavLink>)}
        </nav>}
        <button type="button" className="min-h-11 underline decoration-papel/40 underline-offset-4 hover:decoration-papel" onClick={() => supabase.auth.signOut({ scope: "local" })}>Salir</button>
      </div>
    </header>
    <main className="mx-auto w-full max-w-5xl grow overflow-x-clip px-5 pt-8 pb-28 min-[60rem]:pb-16"><Outlet /></main>
  </div>;
}
