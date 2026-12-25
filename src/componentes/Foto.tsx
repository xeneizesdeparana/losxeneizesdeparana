import { type ChangeEvent, type KeyboardEvent, type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { aWebp } from "../comun/webp.ts";
import { useAccion } from "../datos/accion.ts";
import { enlaceFoto, reemplazarFoto } from "../servicios/foto.ts";
import type { Afiliado } from "../tipos.ts";
import { Aviso, Boton } from "./Basicos.tsx";

// Proporción 3:4, la de una foto carnet.
const ANCHO = 600, ALTO = 800;

export function Foto({ a, className = "" }: { a: Afiliado; className?: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let vigente = true;
    setUrl("");
    if (a.foto) enlaceFoto(a.foto).then((u) => { if (vigente) setUrl(u); });
    return () => { vigente = false; };
  }, [a.foto]);
  return <div className={`foto ${className}`}>{url ? <img src={url} alt={`Foto de ${a.nombre} ${a.apellido}`} width={ANCHO} height={ALTO} />
    : <span className="titulo" aria-hidden>{a.nombre[0]}{a.apellido[0]}</span>}</div>;
}

/** Foto con una cámara en la esquina para cambiarla. "guardar" asigna la ruta a la ficha. */
export function FotoEditable({ a, guardar, className }: { a: Afiliado; guardar: (ruta: string | null) => Promise<unknown>; className?: string }) {
  const [imagen, setImagen] = useState<ImageBitmap>(), [fallo, setFallo] = useState("");
  const archivo = useRef<HTMLInputElement>(null);
  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try { setFallo(""); setImagen(await createImageBitmap(f)); } catch { setFallo("No pudimos abrir ese archivo. Elegí una foto JPG o PNG."); }
  }
  return <div className="grid justify-items-start gap-1">
    <div className="relative"><Foto a={a} className={className} />
      <button type="button" className="foto-cambiar" aria-label={a.foto ? "Cambiar foto" : "Subir foto"} title={a.foto ? "Cambiar foto" : "Subir foto"} onClick={() => archivo.current?.click()}>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden><path d="M3 7.5h4L8.8 5h6.4L17 7.5h4V19H3z" /><circle cx="12" cy="13" r="3.4" /></svg></button></div>
    <input ref={archivo} type="file" accept="image/*" className="hidden" aria-label="Elegir foto" onChange={elegir} />
    {fallo && <Aviso>{fallo}</Aviso>}
    {imagen && <Recorte imagen={imagen} a={a} guardar={guardar} cerrar={() => { imagen.close(); setImagen(undefined); }} />}
  </div>;
}

function Recorte({ imagen, a, guardar, cerrar }: { imagen: ImageBitmap; a: Afiliado; guardar: (ruta: string | null) => Promise<unknown>; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null), lienzo = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(1), [centro, setCentro] = useState({ x: 0, y: 0 });
  const { ocupado, error, hacer } = useAccion();
  const escala = Math.max(ANCHO / imagen.width, ALTO / imagen.height) * zoom;
  const limitar = useCallback((c: { x: number; y: number }) => {
    const mx = (imagen.width * escala - ANCHO) / 2, my = (imagen.height * escala - ALTO) / 2;
    return { x: Math.max(-mx, Math.min(mx, c.x)), y: Math.max(-my, Math.min(my, c.y)) };
  }, [imagen, escala]);
  const { x, y } = limitar(centro);

  useEffect(() => { dialogo.current?.showModal(); }, []);
  useEffect(() => {
    const ctx = lienzo.current!.getContext("2d")!;
    const w = imagen.width * escala, h = imagen.height * escala;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, ANCHO, ALTO);
    ctx.drawImage(imagen, (ANCHO - w) / 2 + x, (ALTO - h) / 2 + y, w, h);
  }, [imagen, escala, x, y]);

  function mover(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.buttons) return;
    const f = ANCHO / e.currentTarget.clientWidth;
    setCentro((c) => { const l = limitar(c); return limitar({ x: l.x + e.movementX * f, y: l.y + e.movementY * f }); });
  }
  function teclas(e: KeyboardEvent) {
    const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
    if (!d) return;
    e.preventDefault();
    setCentro((c) => limitar({ x: c.x + d[0], y: c.y + d[1] }));
  }
  const subir = () => hacer(async () => {
    await reemplazarFoto(a.user_id, await aWebp(lienzo.current!), a.foto, guardar);
    dialogo.current?.close();
  });
  return <dialog ref={dialogo} className="dialogo" aria-labelledby="t-foto" onClose={cerrar}>
    <h3 id="t-foto" className="titulo text-2xl">Acomodá la foto</h3>
    <p>Es la que va a ir en el carnet: que se vea bien la cara. Arrastrala para moverla.</p>
    <canvas ref={lienzo} width={ANCHO} height={ALTO} tabIndex={0} role="img" aria-label="Vista previa. Movela con las flechas del teclado."
      className="recorte" onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={mover} onKeyDown={teclas} />
    <label className="grid gap-1"><span className="font-semibold">Acercar</span>
      <input type="range" min="1" max="3" step="0.02" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="accent-acento" /></label>
    {error && <Aviso>{error}</Aviso>}
    <div className="flex flex-wrap gap-3"><Boton ocupado={ocupado} onClick={subir}>{ocupado ? "Guardando" : "Usar esta foto"}</Boton>
      <Boton variante="texto" onClick={() => dialogo.current?.close()}>Cancelar</Boton></div>
  </dialog>;
}
