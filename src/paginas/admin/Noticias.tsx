import { type FormEvent, useCallback, useEffect, useState } from "react";
import { fechaCorta } from "../../comun/formato.ts";
import { Area, Aviso, Boton, Campo, Confirmar, Tilde } from "../../componentes/Basicos.tsx";
import { useAccion } from "../../datos/accion.ts";
import { guardarBotonNoticias, guardarNoticia, leerNoticias, quitarNoticia } from "../../servicios/secciones.ts";
import type { AjustesNoticias, Noticia } from "../../tipos.ts";
import { CuerpoNoticia } from "../../bloques/Noticias.tsx";
import { PanelCarrusel } from "./Carrusel.tsx";
import { Pestanas } from "./Pestanas.tsx";

const EJEMPLO = "https://www.instagram.com/p/…";

export function PanelNoticias() {
  const [d, setD] = useState<{ noticias: Noticia[]; ajustes: AjustesNoticias }>(), [fallo, setFallo] = useState(false), [editando, setEditando] = useState<string>();
  const leer = useCallback(() => leerNoticias(true).then((x) => { setD(x); setFallo(false); }, () => setFallo(true)), []);
  useEffect(() => { leer(); }, [leer]);
  const cerrar = async () => { await leer(); setEditando(undefined); };
  return <div>
    <h1 className="titulo mb-5 text-5xl text-acento sm:text-6xl">Administrar</h1>
    <Pestanas />
    {fallo && <Aviso>No pudimos cargar las noticias. Revisá tu conexión y volvé a entrar.</Aviso>}
    {d && <div className="grid max-w-3xl gap-6">
      {editando === "nueva" ? <Formulario cerrar={cerrar} cancelar={() => setEditando(undefined)} />
        : <Boton className="justify-self-start" onClick={() => setEditando("nueva")}>Escribir noticia</Boton>}
      <PanelCarrusel />
      {d.noticias.length === 0 && editando !== "nueva" && <p>Todavía no hay noticias. La primera que publiques va a aparecer en Social.</p>}
      {d.noticias.map((n) => editando === n.id ? <Formulario key={n.id} n={n} cerrar={cerrar} cancelar={() => setEditando(undefined)} />
        : <Tarjeta key={n.id} n={n} ajustes={d.ajustes} leer={leer} editar={() => setEditando(n.id)} />)}
      <BotonComun key={`${d.ajustes.noticias_boton}${d.ajustes.noticias_enlace}`} a={d.ajustes} leer={leer} />
    </div>}
  </div>;
}

function Tarjeta({ n, ajustes, leer, editar }: { n: Noticia; ajustes: AjustesNoticias; leer: () => Promise<void>; editar: () => void }) {
  const { ocupado, error, hacer } = useAccion(), [quitar, setQuitar] = useState(false);
  return <section className="hoja" aria-label={n.titulo}>
    <div><h2 className="titulo text-3xl wrap-anywhere">{n.titulo}</h2>
      <p className="mt-2"><span className={`marca ${n.publicada ? "m-pagada" : ""}`}>{n.publicada ? "Publicada" : "Oculta"}</span> {n.fecha_publicacion ? `Desde el ${fechaCorta(n.fecha_publicacion)}` : "Todavía no se publicó"}. {n.donar ? "Con botón Donar." : "Sin botón Donar."}</p></div>
    <CuerpoNoticia n={n} ajustes={ajustes} />
    {error && <Aviso>{error}</Aviso>}
    {quitar ? <Confirmar pregunta="¿Eliminar esta noticia?" detalle="No se puede recuperar. Si solo querés que no se vea, ocultala." boton="Eliminar" ocupado={ocupado}
      aceptar={() => hacer(async () => { await quitarNoticia(n.id); await leer(); })} cancelar={() => setQuitar(false)} />
      : <div className="flex flex-wrap gap-3"><Boton variante="linea" onClick={editar}>Editar</Boton>
        <Boton variante="linea" ocupado={ocupado} onClick={() => hacer(async () => { await guardarNoticia(n.id, { ...n, publicada: !n.publicada }); await leer(); })}>{n.publicada ? "Ocultar" : "Publicar"}</Boton>
        <Boton variante="texto" onClick={() => setQuitar(true)}>Eliminar</Boton></div>}
  </section>;
}

function Formulario({ n, cerrar, cancelar }: { n?: Noticia; cerrar: () => Promise<void>; cancelar: () => void }) {
  const { ocupado, error, hacer } = useAccion();
  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), t = (k: string) => String(f.get(k) ?? "").trim();
    hacer(async () => { await guardarNoticia(n?.id ?? null, { titulo: t("titulo"), texto: t("texto"), instagram: t("instagram"), publicada: f.has("publicada"), donar: f.has("donar") }); await cerrar(); });
  }
  return <form onSubmit={guardar} className="hoja" aria-label={n ? `Editar ${n.titulo}` : "Noticia nueva"}>
    <h2 className="titulo text-3xl">{n ? "Editar noticia" : "Noticia nueva"}</h2>
    <Campo etiqueta="Título" name="titulo" defaultValue={n?.titulo} maxLength={120} required />
    <Area etiqueta="Noticia" name="texto" rows={8} defaultValue={n?.texto} maxLength={5000} required />
    <Campo etiqueta="Enlace de Instagram" name="instagram" inputMode="url" autoCapitalize="none" defaultValue={n?.instagram ?? ""} placeholder={EJEMPLO} ayuda="Opcional. En Instagram tocá Compartir y después Copiar enlace." />
    <Tilde name="donar" defaultChecked={n?.donar ?? true}><strong>Botón Donar.</strong> Cada afiliado elige cuánto dona y paga en Mercado Pago. Se ve cuando hay una cuenta conectada.</Tilde>
    <Tilde name="publicada" defaultChecked={n?.publicada ?? true}>Que la vean los afiliados. Si no, queda guardada solo en el panel.</Tilde>
    {error && <Aviso>{error}</Aviso>}
    <div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={ocupado}>Guardar</Boton><Boton variante="texto" onClick={cancelar}>Cancelar</Boton></div>
  </form>;
}

function BotonComun({ a, leer }: { a: AjustesNoticias; leer: () => Promise<void> }) {
  const { ocupado, error, hacer } = useAccion();
  return <form className="hoja" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); hacer(async () => { await guardarBotonNoticias(String(f.get("boton")), String(f.get("enlace"))); await leer(); }); }}>
    <div><h2 className="titulo text-3xl">Botón de Instagram</h2><p className="mt-2">Dice lo mismo en todas las noticias y lleva al enlace de cada una.</p></div>
    <div className="grid gap-4 sm:grid-cols-2"><Campo etiqueta="Texto del botón" name="boton" defaultValue={a.noticias_boton} maxLength={40} required />
      <Campo etiqueta="Instagram de la peña" name="enlace" inputMode="url" autoCapitalize="none" defaultValue={a.noticias_enlace ?? ""} placeholder="https://www.instagram.com/…" ayuda="Se usa en las noticias que no tengan enlace propio. Vacío: esas noticias van sin botón." /></div>
    {error && <Aviso>{error}</Aviso>}
    <Boton type="submit" ocupado={ocupado} className="justify-self-start">Guardar botón</Boton></form>;
}
