import { useEffect, useState } from "react";
import { Aviso, Boton, Campo } from "../../componentes/Basicos.tsx";
import { ElegirImagen, type Imagen, Mover, mudar } from "../../componentes/ElegirImagen.tsx";
import { useAccion } from "../../datos/accion.ts";
import { guardarCarrusel, leerCarrusel } from "../../servicios/beneficios.ts";
import { guardarConImagenes, urlImagen } from "../../servicios/imagenes.ts";
import type { FotoCarrusel } from "../../tipos.ts";

interface Item { clave: string; foto: string | null; nueva?: Imagen; texto: string }

/** Las fotos que pasan en Inicio. Nada cambia hasta tocar Guardar. */
export function PanelCarrusel() {
  const [guardadas, setGuardadas] = useState<FotoCarrusel[]>(), [lista, setLista] = useState<Item[]>([]), [abierto, setAbierto] = useState(false), [fallo, setFallo] = useState(false);
  const { ocupado, error, listo, hacer } = useAccion();
  const abrir = (f: FotoCarrusel[]) => { setGuardadas(f); setLista(f.map((x) => ({ ...x, clave: crypto.randomUUID() }))); };
  useEffect(() => { leerCarrusel().then(abrir, () => setFallo(true)); }, []);
  const cambiar = (clave: string, d: Partial<Item>) => setLista((l) => l.map((x) => (x.clave === clave ? { ...x, ...d } : x)));
  async function guardar() {
    if (await hacer(async () => {
      await guardarConImagenes("carrusel", lista.map((x) => x.nueva?.archivo ?? x.foto), guardadas!.map((x) => x.foto),
        (rutas) => guardarCarrusel(lista.map((x, i) => ({ foto: rutas[i]!, texto: x.texto.trim() }))));
      abrir(await leerCarrusel());
    }, "Guardamos las fotos. Ya se ven en Inicio.")) setAbierto(false);
  }
  if (fallo) return <Aviso>No pudimos cargar las fotos del carrusel. Revisá tu conexión y volvé a entrar.</Aviso>;
  if (!guardadas) return null;
  return <section className="hoja" aria-labelledby="t-carrusel">
    <div><h2 id="t-carrusel" className="titulo text-3xl">Fotos de Inicio</h2>
      <p className="mt-2">Pasan al final de Inicio y llevan a Social. {guardadas.length === 0 ? "Todavía no hay ninguna." : `Hay ${guardadas.length}.`}</p></div>
    {listo && !abierto && <Aviso tipo="info">{listo}</Aviso>}
    {!abierto ? <Boton variante="linea" onClick={() => setAbierto(true)}>Cambiar fotos</Boton> : <>
      <ul className="renglones">{lista.map((x, i) => <li key={x.clave} className="flex-wrap items-start! sm:flex-nowrap">
        <img src={x.nueva?.vista ?? urlImagen(x.foto!)} alt={`Foto ${i + 1}`} className="aspect-4/3 w-32 shrink-0 object-cover" />
        <div className="grid min-w-0 grow basis-60 gap-2"><Campo etiqueta="Texto de la foto" value={x.texto} maxLength={120} placeholder="Opcional" onChange={(e) => cambiar(x.clave, { texto: e.target.value })} />
          <div className="flex flex-wrap items-center gap-x-4"><ElegirImagen variante="texto" texto="Reemplazar" lado={1400} elegidas={([n]) => cambiar(x.clave, { nueva: n })} />
            <Boton variante="texto" aria-label={`Quitar foto ${i + 1}`} onClick={() => setLista(lista.filter((y) => y !== x))}>Quitar</Boton>
            <span className="ml-auto"><Mover i={i} total={lista.length} nombre={`foto ${i + 1}`} mover={(h) => setLista(mudar(lista, i, h))} /></span></div></div></li>)}</ul>
      <div><ElegirImagen texto="Agregar fotos" lado={1400} varias elegidas={(n) => setLista((l) => [...l, ...n.map((nueva) => ({ clave: crypto.randomUUID(), foto: null, nueva, texto: "" }))])} />
        <p className="mt-2 text-sm text-suave">Podés elegir varias juntas. Se ven apaisadas, así que las verticales se recortan arriba y abajo.</p></div>
      {error && <Aviso>{error}</Aviso>}
      <div className="flex flex-wrap gap-3 border-t border-linea pt-5"><Boton ocupado={ocupado} onClick={guardar}>Guardar fotos</Boton>
        <Boton variante="texto" onClick={() => { abrir(guardadas); setAbierto(false); }}>Cancelar</Boton></div></>}
  </section>;
}
