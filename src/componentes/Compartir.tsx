import { useState } from "react";
import { urlApp } from "../comun/config.ts";

/** Abre el menú de compartir del teléfono. Donde no existe, copia el enlace. */
export function Compartir({ ruta, titulo }: { ruta: string; titulo: string }) {
  const [aviso, setAviso] = useState("");
  async function compartir() {
    const url = `${urlApp}#${ruta}`;
    if (navigator.share) {
      try { await navigator.share({ title: titulo, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setAviso("Enlace copiado"); setTimeout(() => setAviso(""), 2500); } catch { prompt("Copiá el enlace:", url); }
  }
  return <span className="flex items-center gap-2"><span role="status" className="text-sm font-semibold">{aviso}</span>
    <button type="button" className="icono -my-2 -mr-2.5" onClick={compartir} aria-label={`Compartir: ${titulo}`} title="Compartir">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg></button></span>;
}
