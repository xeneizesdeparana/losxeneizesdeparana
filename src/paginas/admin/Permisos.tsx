import { type FormEvent, useCallback, useEffect, useState } from "react";
import { PERMISOS, PERMISOS_INICIALES, type Permiso } from "../../comun/permisos.ts";
import { Aviso, Boton, Campo, Tilde } from "../../componentes/Basicos.tsx";
import { useAccion } from "../../datos/accion.ts";
import { guardarPermisos, nombrarAdministrador, quitarAdministrador } from "../../servicios/administracion.ts";
import { supabase } from "../../servicios/supabase.ts";
import { Pestanas } from "./Pestanas.tsx";

interface Persona { user_id: string; general: boolean; permisos: Permiso[]; nombre: string; email: string }

export function PanelPermisos() {
  const [lista, setLista] = useState<Persona[]>(), [fallo, setFallo] = useState(false);
  const leer = useCallback(async () => {
    const r = await supabase.from("administradores").select("user_id, general, permisos").order("fecha_alta");
    const s = r.data && await supabase.from("solicitudes").select("user_id, nombre, apellido, email").in("user_id", r.data.map((x) => x.user_id));
    if (!r.data || !s?.data) return setFallo(true);
    setFallo(false);
    setLista(r.data.map((x) => {
      const p = s.data.find((y) => y.user_id === x.user_id);
      return { ...x, nombre: p ? `${p.nombre} ${p.apellido}` : "Sin datos", email: p?.email ?? "" } as Persona;
    }));
  }, []);
  useEffect(() => { leer(); }, [leer]);
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    <p className="mb-8 max-w-prose">Quien administra siempre ve a los afiliados, sus fichas, cuotas, pagos y deudas. Lo que puede cambiar lo habilitás vos, por bloques.</p>
    {fallo && <Aviso>No pudimos cargar los permisos. Revisá tu conexión y volvé a entrar.</Aviso>}
    {lista && <div className="grid gap-6">
      {lista.map((p) => p.general
        ? <section key={p.user_id} className="hoja"><div><h2 className="titulo text-2xl">{p.nombre}</h2><p className="wrap-anywhere">{p.email}</p></div>
          <p><strong>Administración general:</strong> puede todo, es la única que da permisos y sus movimientos no los ve nadie más. La cuenta de Mercado Pago la conecta quien tenga ese bloque.</p></section>
        : <Limitado key={`${p.user_id}${p.permisos}`} p={p} leer={leer} />)}
      <Nuevo key={lista.length} leer={leer} iniciales={lista.some((p) => p.permisos.includes("mercado_pago")) ? PERMISOS_INICIALES : [...PERMISOS_INICIALES, "mercado_pago"]} />
    </div>}
  </div>;
}

function Bloques({ elegidos, cambiar }: { elegidos: Permiso[]; cambiar: (p: Permiso[]) => void }) {
  return <fieldset className="grid gap-x-8 gap-y-3 sm:grid-cols-2"><legend className="mb-3 font-semibold">Puede</legend>
    {PERMISOS.map(({ clave, nombre, detalle }) => <Tilde key={clave} checked={elegidos.includes(clave)}
      onChange={(e) => cambiar(e.target.checked ? [...elegidos, clave] : elegidos.filter((x) => x !== clave))}>
      <strong>{nombre}</strong><span className="block text-[.95rem]">{detalle}</span></Tilde>)}</fieldset>;
}

function Limitado({ p, leer }: { p: Persona; leer: () => Promise<void> }) {
  const [elegidos, setElegidos] = useState(p.permisos);
  const { ocupado, error, hacer } = useAccion();
  const cambio = [...elegidos].sort().join() !== [...p.permisos].sort().join();
  return <section className="hoja" aria-label={`Permisos de ${p.nombre}`}>
    <div><h2 className="titulo text-2xl">{p.nombre}</h2><p className="wrap-anywhere">{p.email}</p></div>
    <Bloques elegidos={elegidos} cambiar={setElegidos} />
    {error && <Aviso>{error}</Aviso>}
    <div className="flex flex-wrap gap-3">
      <Boton ocupado={ocupado} disabled={!cambio} onClick={() => hacer(async () => { await guardarPermisos(p.user_id, elegidos); await leer(); })}>Guardar permisos</Boton>
      <Boton variante="texto" ocupado={ocupado} onClick={() => hacer(async () => { await quitarAdministrador(p.user_id); await leer(); })}>Quitar de la administración</Boton></div>
  </section>;
}

function Nuevo({ leer, iniciales }: { leer: () => Promise<void>; iniciales: Permiso[] }) {
  const [elegidos, setElegidos] = useState<Permiso[]>(iniciales);
  const { ocupado, error, listo, hacer } = useAccion();
  function sumar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    hacer(async () => { await nombrarAdministrador(String(new FormData(f).get("email")), elegidos); f.reset(); await leer(); }, "Listo, ya puede entrar al panel.");
  }
  return <form onSubmit={sumar} className="hoja"><h2 className="titulo text-3xl">Sumar a alguien</h2>
    <Campo etiqueta="Correo" name="email" type="email" required ayuda="Primero tiene que registrarse en la app y confirmar su correo." />
    <Bloques elegidos={elegidos} cambiar={setElegidos} />
    {error && <Aviso>{error}</Aviso>}{listo && <Aviso tipo="info">{listo}</Aviso>}
    <Boton type="submit" ocupado={ocupado} className="justify-self-start">Dar acceso</Boton></form>;
}
