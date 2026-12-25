import type { Session } from "@supabase/supabase-js";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { PublicacionSola } from "../bloques/Noticias.tsx";
import { MarcoPublico } from "../componentes/MarcoPublico.tsx";
import { Espera } from "../componentes/Basicos.tsx";
import { supabase } from "../servicios/supabase.ts";

const Contexto = createContext<{ sesion: Session | null; lista: boolean }>({ sesion: null, lista: false });
export const useSesion = () => useContext(Contexto);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<{ sesion: Session | null; lista: boolean }>({ sesion: null, lista: false });
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEstado({ sesion: data.session, lista: true }));
    const { data } = supabase.auth.onAuthStateChange((_, sesion) => setEstado({ sesion, lista: true }));
    return () => data.subscription.unsubscribe();
  }, []);
  return <Contexto value={estado}>{children}</Contexto>;
}

export function SoloConSesion() {
  const { sesion, lista } = useSesion(), { pathname } = useLocation();
  if (!lista) return <Espera texto="Cargando" />;
  // Una publicación compartida se lee sin cuenta.
  const publicacion = !sesion && pathname.match(/^\/social\/([^/]+)$/)?.[1];
  if (publicacion) return <MarcoPublico><PublicacionSola id={publicacion} /></MarcoPublico>;
  return sesion ? <Outlet /> : <Navigate to="/ingresar" replace state={{ de: pathname }} />;
}
