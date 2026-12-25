import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { Boton, Espera } from "../componentes/Basicos.tsx";
import { supabase } from "../servicios/supabase.ts";
import { useSesion } from "../sesion/Sesion.tsx";
import type { Permiso } from "../comun/permisos.ts";
import type { Solicitud } from "../tipos.ts";
import { type FichaCompleta, leerFicha } from "./consultas.ts";

interface Cuenta { ficha: FichaCompleta | null; solicitud: Solicitud | null; esAdmin: boolean; general: boolean; permisos: Permiso[]; pendientes: number; recargar: () => Promise<void> }
const Contexto = createContext<Cuenta | null>(null);
/** Fuera de la sesión, como en una publicación compartida, no hay cuenta. */
export const useCuenta = () => useContext(Contexto)!;
/** Qué mostrar según los permisos. Quien decide de verdad es la base. */
export function usePuede() {
  const { general, permisos } = useCuenta();
  return (...alguno: Permiso[]) => general || alguno.some((p) => permisos.includes(p));
}
/** Solo dentro de SoloAfiliados, donde la ficha existe. */
export const useDatos = () => { const c = useCuenta(); return { ...c.ficha!, recargar: c.recargar }; };

async function leer(userId: string): Promise<Omit<Cuenta, "recargar">> {
  const [ficha, admin, propia] = await Promise.all([
    leerFicha("user_id", userId),
    supabase.from("administradores").select("general, permisos").eq("user_id", userId).maybeSingle(),
    supabase.from("solicitudes").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  if (admin.error ?? propia.error) throw admin.error ?? propia.error;
  let pendientes = 0;
  const general = Boolean(admin.data?.general), permisos = (admin.data?.permisos ?? []) as Permiso[];
  if (general || permisos.includes("solicitudes")) {
    const r = await supabase.from("solicitudes").select("user_id", { count: "exact", head: true }).eq("estado", "pendiente");
    pendientes = r.count ?? 0;
  }
  return { ficha, esAdmin: Boolean(admin.data), general, permisos, solicitud: propia.data as Solicitud | null, pendientes };
}

export function ConDatos() {
  const userId = useSesion().sesion!.user.id;
  const [cuenta, setCuenta] = useState<Omit<Cuenta, "recargar">>();
  const [fallo, setFallo] = useState(false);
  const recargar = useCallback(async () => {
    try {
      setCuenta(await leer(userId));
      setFallo(false);
    } catch (e) {
      console.error(e);
      setFallo(true);
    }
  }, [userId]);
  useEffect(() => {
    recargar();
    // Al volver a la app se muestran datos frescos.
    const alVolver = () => { if (document.visibilityState === "visible") recargar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [recargar]);

  if (cuenta) return <Contexto value={{ ...cuenta, recargar }}><Outlet /></Contexto>;
  if (!fallo) return <Espera texto="Cargando" />;
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
    <Mensaje titulo="No pudimos cargar tus datos" texto="Revisá la conexión a internet y volvé a intentar.">
      <Boton onClick={recargar}>Volver a intentar</Boton></Mensaje></main>;
}

function Mensaje({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return <div className="grid max-w-xl justify-items-start gap-5">
    <h1 className="titulo text-3xl sm:text-5xl">{titulo}</h1><p>{texto}</p>{children}</div>;
}

export function SoloAfiliados() {
  const { ficha, esAdmin, solicitud, recargar } = useCuenta();
  if (ficha) return <Outlet />;
  if (esAdmin) return <Navigate to="/admin" replace />;
  if (solicitud?.estado === "rechazada") {
    return <Mensaje titulo="Tu solicitud no fue aprobada" texto="Hablá con la administración de la peña para saber el motivo. Si fue un error, pueden aprobarla desde esta misma cuenta." />;
  }
  return <Mensaje titulo={`Gracias por sumarte${solicitud?.nombre ? `, ${solicitud.nombre}` : ""}`}
    texto="Tu solicitud ya llegó a la administración. Cuando la aprueben vas a ver acá tu número de afiliado, tu categoría y tus cuotas.">
    <Boton variante="linea" onClick={recargar}>Ver si ya la aprobaron</Boton></Mensaje>;
}

/** Afiliados y administración. El resto ve en qué quedó su solicitud. */
export function SoloMiembros() {
  const { ficha, esAdmin } = useCuenta();
  return ficha || esAdmin ? <Outlet /> : <SoloAfiliados />;
}

export function SoloAdministradores() {
  return useCuenta().esAdmin ? <Outlet /> : <Navigate to="/" replace />;
}
/** Sin "permiso", la sección es solo para la administración general. */
export function Con({ permiso = [], children }: { permiso?: Permiso[]; children: ReactNode }) {
  return usePuede()(...permiso) ? children : <Navigate to="/admin" replace />;
}
