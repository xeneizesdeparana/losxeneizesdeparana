import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Espera } from "../componentes/Basicos.tsx";
import { Ingresar } from "../paginas/Acceso.tsx";
import { type EstadoApp, esGeneral, leerEstadoApp } from "../servicios/estado.ts";
import { useSesion } from "../sesion/Sesion.tsx";
import { Anuncio } from "./Anuncio.tsx";
import { EnMantenimiento } from "./EnMantenimiento.tsx";
import { anotarVisto, olvidarVisita, tocaMostrar } from "./visto.ts";

const ABIERTA: EstadoApp = { mantenimiento: null, aviso: null };
const Contexto = createContext<EstadoApp & { actualizar: () => Promise<void> }>({ ...ABIERTA, actualizar: async () => {} });
export const useEstadoApp = () => useContext(Contexto);

/** Cierra la app en mantenimiento, salvo para la administración general, y muestra el aviso vigente. */
export function Puerta({ children }: { children: ReactNode }) {
  const { sesion, lista } = useSesion(), { pathname } = useLocation(), id = sesion?.user.id;
  const [estado, setEstado] = useState<EstadoApp>(), [, setCerrados] = useState(0);
  const [general, setGeneral] = useState<{ id: string; si: boolean }>();
  const actualizar = useCallback(async () => {
    // Si no se puede consultar, vale lo último que se supo. El backend igual controla.
    try { setEstado(await leerEstadoApp()); } catch (e) { console.error(e); setEstado((a) => a ?? ABIERTA); }
  }, []);
  useEffect(() => {
    actualizar();
    // Una consulta que no contesta no puede dejar la app en blanco.
    const tope = setTimeout(() => setEstado((a) => a ?? ABIERTA), 4000);
    const siVisible = () => { if (document.visibilityState === "visible") actualizar(); };
    const cada = setInterval(siVisible, 60_000);
    document.addEventListener("visibilitychange", siVisible);
    return () => { clearTimeout(tope); clearInterval(cada); document.removeEventListener("visibilitychange", siVisible); };
  }, [actualizar]);

  useEffect(() => { if (lista && !id) olvidarVisita(); }, [lista, id]);

  const cerrada = Boolean(estado?.mantenimiento);
  useEffect(() => {
    if (!cerrada || !id) return;
    let vigente = true;
    esGeneral(id).then((si) => { if (vigente) setGeneral({ id, si }); }, () => { if (vigente) setGeneral((g) => (g?.id === id ? g : { id, si: false })); });
    return () => { vigente = false; };
  }, [cerrada, id, estado]); // con cada consulta, por si la anterior falló

  if (!estado || !lista) return <Espera texto="Cargando" />;
  if (estado.mantenimiento) {
    if (id && general?.id !== id) return <Espera texto="Cargando" />;
    // La general entra por su propia dirección, que figura en el panel, o recupera su contraseña.
    if (!id && pathname === "/general") return <Ingresar />;
    const ingresando = !id && pathname === "/recuperar";
    if (!(id && general?.si) && !ingresando && pathname !== "/nueva-clave") return <EnMantenimiento {...estado.mantenimiento} conSesion={Boolean(id)} />;
  }
  const { aviso } = estado;
  return <Contexto value={{ ...estado, actualizar }}>{children}
    {id && aviso && pathname !== "/admin/mantenimiento" && tocaMostrar(id, aviso)
      && <Anuncio key={id + aviso.id} titulo={aviso.titulo} texto={aviso.texto} cerrar={() => { anotarVisto(id, aviso.id); setCerrados((n) => n + 1); }} />}</Contexto>;
}
