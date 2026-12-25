import { type ChangeEvent, useRef, useState } from "react";
import { aWebp } from "../comun/webp.ts";
import { Boton } from "./Basicos.tsx";

export interface Imagen { archivo: Blob; vista: string }

async function preparar(f: File, lado: number): Promise<Imagen> {
  const original = await createImageBitmap(f), escala = Math.min(1, lado / Math.max(original.width, original.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(original.width * escala)); lienzo.height = Math.max(1, Math.round(original.height * escala));
  const ctx = lienzo.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(original, 0, 0, lienzo.width, lienzo.height);
  original.close();
  const archivo = await aWebp(lienzo, 0.82);
  return { archivo, vista: URL.createObjectURL(archivo) };
}

/** Botón para elegir una o varias imágenes. Las achica a "lado" y las pasa a WebP. */
export function ElegirImagen({ texto, lado, varias, elegidas, variante = "linea" }: { texto: string; lado: number; varias?: boolean; elegidas: (i: Imagen[]) => void; variante?: "linea" | "texto" }) {
  const entrada = useRef<HTMLInputElement>(null), [ocupado, setOcupado] = useState(false), [fallo, setFallo] = useState(false);
  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    const archivos = [...(e.target.files ?? [])], listas: Imagen[] = [];
    e.target.value = "";
    setOcupado(true); setFallo(false);
    for (const f of archivos) try { listas.push(await preparar(f, lado)); } catch { setFallo(true); }
    setOcupado(false);
    if (listas.length > 0) elegidas(listas);
  }
  return <><Boton variante={variante} ocupado={ocupado} onClick={() => entrada.current?.click()}>{ocupado ? "Preparando" : texto}</Boton>
    <input ref={entrada} type="file" accept="image/*" multiple={varias} className="hidden" aria-label={texto} onChange={elegir} />
    {fallo && <p role="alert" className="text-rojo">No pudimos abrir un archivo. Usá imágenes JPG o PNG.</p>}</>;
}

/** Cambia de lugar un elemento de una lista. */
export function Mover({ i, total, nombre, mover }: { i: number; total: number; nombre: string; mover: (hasta: number) => void }) {
  const flecha = (hasta: number, texto: string, d: string) => <button type="button" className="icono disabled:opacity-30" disabled={hasta < 0 || hasta >= total} aria-label={`${texto} ${nombre}`} title={texto} onClick={() => mover(hasta)}>
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg></button>;
  return <span className="flex">{flecha(i - 1, "Subir", "m5 15 7-7 7 7")}{flecha(i + 1, "Bajar", "m5 9 7 7 7-7")}</span>;
}
export const mudar = <T,>(lista: T[], i: number, hasta: number) => { const l = [...lista]; l.splice(hasta, 0, ...l.splice(i, 1)); return l; };
