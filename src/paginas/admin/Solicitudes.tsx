import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { mensaje } from "../../comun/errores.ts";
import { fechaCorta, hoy, numeroSocio, pesos } from "../../comun/formato.ts";
import { Aviso, Boton, Campo, Selector } from "../../componentes/Basicos.tsx";
import { useCuenta } from "../../datos/Datos.tsx";
import { aprobarSolicitud, rechazarSolicitud } from "../../servicios/administracion.ts";
import { useSesion } from "../../sesion/Sesion.tsx";
import { supabase } from "../../servicios/supabase.ts";
import type { Categoria, Personales, Solicitud } from "../../tipos.ts";
import { Pestanas } from "./Pestanas.tsx";

export function Solicitudes() {
  const { recargar } = useCuenta(), yo = useSesion().sesion!.user.id;
  const [datos, setDatos] = useState<{ solicitudes: Solicitud[]; categorias: Categoria[]; personales: (Personales & { user_id: string })[] }>();
  const [error, setError] = useState(""), [alta, setAlta] = useState<{ id: string; numero: number; nombre: string }>();
  const leer = useCallback(async () => {
    const [s, c, p] = await Promise.all([
      supabase.from("solicitudes").select("*").neq("estado", "aprobada").order("fecha"),
      supabase.from("categorias").select("*").eq("activa", true).order("importe_mensual"),
      supabase.from("datos_personales").select("*"),
    ]);
    if (s.error ?? c.error ?? p.error) return setError("No pudimos cargar las solicitudes. Revisá tu conexión y volvé a entrar.");
    setError("");
    setDatos({ solicitudes: s.data as Solicitud[], categorias: c.data as Categoria[], personales: p.data as (Personales & { user_id: string })[] });
  }, []);
  useEffect(() => { leer(); }, [leer]);
  const resuelta = async () => { await Promise.all([leer(), recargar()]); };

  const pendientes = datos?.solicitudes.filter((s) => s.estado === "pendiente") ?? [];
  const rechazadas = datos?.solicitudes.filter((s) => s.estado === "rechazada" && s.user_id !== yo) ?? [];
  const tarjeta = (s: Solicitud) => <Tarjeta key={s.user_id} s={s} p={datos!.personales.find((x) => x.user_id === s.user_id)} repetido={datos!.personales.some((x) => x.user_id !== s.user_id && x.dni && x.dni === datos!.personales.find((y) => y.user_id === s.user_id)?.dni)} categorias={datos!.categorias} alTerminar={async (a) => { setAlta(a); await resuelta(); }} />;
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    <div className="grid gap-6">
      {error && <Aviso>{error}</Aviso>}
      {alta && <Aviso tipo="info">{alta.nombre} ya es de la peña con el número {numeroSocio(alta.numero)}. <Link className="enlace" to={`/admin/afiliados/${alta.id}`}>Ver su ficha</Link></Aviso>}
      {datos && (pendientes.length ? pendientes.map(tarjeta) : <p>No hay solicitudes para revisar. Cuando alguien se registre en la app, aparece acá.</p>)}
      {rechazadas.length > 0 && <details><summary className="cursor-pointer py-2 font-semibold">Rechazadas ({rechazadas.length})</summary>
        <div className="mt-4 grid gap-6">{rechazadas.map(tarjeta)}</div></details>}
    </div>
  </div>;
}

function Tarjeta({ s, p, repetido, categorias, alTerminar }: { s: Solicitud; p?: Personales; repetido: boolean; categorias: Categoria[]; alTerminar: (a?: { id: string; numero: number; nombre: string }) => Promise<void> }) {
  const [error, setError] = useState(""), [ocupado, setOcupado] = useState(false);
  async function hacer(tarea: () => Promise<{ id: string; numero: number; nombre: string } | undefined>) {
    setOcupado(true); setError("");
    try { await alTerminar(await tarea()); } catch (e) { setError(mensaje(e)); }
    setOcupado(false);
  }
  function aprobar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    hacer(async () => {
      const r = await aprobarSolicitud({ user_id: s.user_id, nombre: f.nombre, apellido: f.apellido, categoria_id: f.categoria_id, fecha_alta: f.fecha_alta });
      return { id: r.afiliado_id, numero: r.numero_afiliado, nombre: f.nombre };
    });
  }
  return <form onSubmit={aprobar} className="hoja">
    <div><h2 className="titulo text-2xl">{`${s.nombre} ${s.apellido}`.trim() || "Sin nombre"}</h2>
      <p className="wrap-anywhere">{s.email}, se registró el {fechaCorta(s.fecha)}</p></div>
    <dl className="datos"><div><dt>DNI</dt><dd>{p?.dni ? Number(p.dni).toLocaleString("es-AR") : "Sin cargar"}</dd></div><div><dt>Fecha de nacimiento</dt><dd>{p?.fecha_nacimiento ? fechaCorta(p.fecha_nacimiento) : "Sin cargar"}</dd></div>
      <div><dt>Teléfono</dt><dd>{p?.telefono ?? "Sin cargar"}</dd></div><div><dt>Domicilio</dt><dd>{p?.domicilio ?? "Sin cargar"}</dd></div></dl>
    {repetido && <Aviso>Ese DNI ya figura en otra cuenta. Revisá que no sea un registro repetido.</Aviso>}
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Nombre" name="nombre" defaultValue={s.nombre} maxLength={80} required />
      <Campo etiqueta="Apellido" name="apellido" defaultValue={s.apellido} maxLength={80} required />
      <Selector etiqueta="Categoría" name="categoria_id" defaultValue="" required>
        <option value="" disabled>Elegí una</option>
        {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}, {pesos(c.importe_mensual)}</option>)}</Selector>
      <Campo etiqueta="Fecha de alta" ayuda="Se emiten las cuotas desde ese mes." name="fecha_alta" type="date" defaultValue={hoy().iso} max={hoy().iso} required />
    </div>
    {error && <Aviso>{error}</Aviso>}
    <div className="flex flex-wrap gap-3">
      <Boton type="submit" ocupado={ocupado}>Aprobar</Boton>
      {s.estado === "pendiente" && <Boton variante="texto" ocupado={ocupado} onClick={() => hacer(async () => { await rechazarSolicitud(s.user_id); return undefined; })}>Rechazar</Boton>}
    </div>
  </form>;
}
