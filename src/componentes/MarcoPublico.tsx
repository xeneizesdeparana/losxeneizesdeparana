import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { config } from "../comun/config.ts";
import { Cabecera } from "./Cabecera.tsx";
import { BotonModo } from "./Modo.tsx";
import { PieRedes } from "./Redes.tsx";

/** Para quien llega con un enlace compartido y no tiene la sesión iniciada. */
export function MarcoPublico({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <div className="flex min-h-dvh flex-col">
    <Cabecera><div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-3">
      <p className="titulo flex items-center gap-3 text-2xl"><img src={`${import.meta.env.BASE_URL}escudo.png`} alt="" width="560" height="454" className="w-14" />{config.pena}</p>
      <div className="flex shrink-0 items-center gap-1"><BotonModo /><Link to="/ingresar" state={{ de: pathname }} className="enlace">Ingresar</Link></div></div></Cabecera>
    <main className="contenido grow overflow-x-clip pb-16">{children}
      <section className="hoja" data-invertido aria-labelledby="t-sumate"><h2 id="t-sumate" className="titulo text-3xl">Sumate a la peña</h2>
        <p>Creá tu cuenta para afiliarte, ver todas las noticias y participar de los sorteos.</p>
        <Link to="/registro" className="boton boton-lleno">Crear mi cuenta</Link></section></main>
    <PieRedes />
  </div>;
}
