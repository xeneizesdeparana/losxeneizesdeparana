import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Aviso, Boton, Campo } from "../../componentes/Basicos.tsx";
import { useAccion } from "../../datos/accion.ts";
import { useEstadoApp } from "../../mantenimiento/Puerta.tsx";
import { guardarRedes, leerEstadoApp, type Redes } from "../../servicios/estado.ts";
import { Pestanas } from "./Pestanas.tsx";

const CAMPOS = [
  ["facebook", "Facebook", "https://www.facebook.com/…"], ["tiktok", "TikTok", "https://www.tiktok.com/@…"], ["instagram", "Instagram", "https://www.instagram.com/…"],
] as const;

export function PanelRedes() {
  // Se lee de nuevo y no del estado general: si esa consulta falló, guardar vaciaría los enlaces.
  const [redes, setRedes] = useState<Redes>(), [fallo, setFallo] = useState(false), [guardado, setGuardado] = useState(false);
  const leer = useCallback(() => leerEstadoApp().then((e) => { if (!e.redes) return setFallo(true); setRedes(e.redes); setFallo(false); }, () => setFallo(true)), []);
  useEffect(() => { leer(); }, [leer]);
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    {fallo && <Aviso>No pudimos cargar las redes. Revisá tu conexión y volvé a entrar.</Aviso>}
    {redes && <div className="max-w-3xl"><Formulario key={JSON.stringify(redes)} redes={redes} leer={leer} guardado={guardado} setGuardado={setGuardado} /></div>}
  </div>;
}

function Formulario({ redes, leer, guardado, setGuardado }: { redes: Redes; leer: () => Promise<void>; guardado: boolean; setGuardado: (v: boolean) => void }) {
  const { ocupado, error, hacer } = useAccion(), { actualizar } = useEstadoApp();
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), t = (k: string) => String(f.get(k) ?? "").trim();
    setGuardado(false);
    hacer(async () => { await guardarRedes({ titulo: t("titulo"), facebook: t("facebook"), tiktok: t("tiktok"), instagram: t("instagram") }); setGuardado(true); await Promise.all([leer(), actualizar()]); });
  }
  return <form className="hoja" onSubmit={guardar} onChange={() => setGuardado(false)}>
    <div><h2 className="titulo text-3xl">Redes de la peña</h2><p className="mt-2">Se ven al pie de las pantallas de los afiliados y en el ingreso. Si dejás una vacía, no aparece.</p></div>
    <Campo etiqueta="Título" name="titulo" defaultValue={redes.titulo} maxLength={60} required />
    {CAMPOS.map(([id, nombre, ejemplo]) => <div key={id} className="grid gap-1"><Campo etiqueta={nombre} name={id} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} defaultValue={redes[id] ?? ""} placeholder={ejemplo} maxLength={300} />
      {redes[id] && <a className="enlace" href={redes[id]} target="_blank" rel="noopener noreferrer">Probar el enlace guardado<span className="sr-only"> de {nombre}</span></a>}</div>)}
    {error && <Aviso>{error}</Aviso>}
    {guardado && <Aviso tipo="info">Listo, ya se ve así en la app.</Aviso>}
    <Boton type="submit" ocupado={ocupado} className="justify-self-start">Guardar redes</Boton></form>;
}
