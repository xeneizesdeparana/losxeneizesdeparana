import type { ReactNode } from "react";
import { useEstadoApp } from "../mantenimiento/Puerta.tsx";
import type { Redes } from "../servicios/estado.ts";

const REDES: { id: Exclude<keyof Redes, "titulo">; nombre: string; dibujo: ReactNode }[] = [
  { id: "facebook", nombre: "Facebook", dibujo: <path fill="currentColor" d="M13.6 22v-8.6h2.9l.5-3.4h-3.4V7.8c0-1 .4-1.8 1.9-1.8H17V3.1A17 17 0 0 0 14.6 3C12 3 10.2 4.5 10.2 7.4V10H7.2v3.4h3V22z" /> },
  { id: "tiktok", nombre: "TikTok", dibujo: <path fill="currentColor" d="M12.6 2.5h3.2c.2 2.4 1.7 4 4 4.2v3.2c-1.5 0-2.8-.4-4-1.200v6.5a6.2 6.2 0 1 1-6.2-6.2l.9.1v3.3a3 3 0 1 0 2.1 2.8z" /> },
  { id: "instagram", nombre: "Instagram", dibujo: <g fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4.1" /><circle cx="17.1" cy="6.9" r=".6" fill="currentColor" strokeWidth="1" /></g> },
];

/** Las redes que tienen enlace. Sin ninguna, no se dibuja nada. */
function useRedes() {
  const { redes } = useEstadoApp();
  return { titulo: redes?.titulo, lista: REDES.flatMap((r) => (redes?.[r.id] ? [{ ...r, enlace: redes[r.id]! }] : [])) };
}
/** El nombre de la cuenta, si está en el enlace. Los enlaces cortos y los de compartir no lo dicen. */
export function cuentaDe(enlace: string) {
  const u = new URL(enlace), partes = u.pathname.split("/").filter(Boolean);
  return partes.length === 1 && !/^v[mt]\./.test(u.hostname) && partes[0] !== "profile.php" ? decodeURIComponent(partes[0]).replace(/^@/, "") : null;
}
const Icono = ({ children }: { children: ReactNode }) => <span className="red"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden>{children}</svg></span>;

export function PieRedes({ conMenu }: { conMenu?: boolean }) {
  const { titulo, lista } = useRedes();
  if (!lista.length) return null;
  return <footer className="redes" data-menu={conMenu || undefined}>
    <h2 className="titulo">{titulo}</h2>
    <div className="redes-vara" aria-hidden />
    <ul>{lista.map((r) => { const cuenta = cuentaDe(r.enlace); return <li key={r.id}><a href={r.enlace} target="_blank" rel="noopener noreferrer"><Icono>{r.dibujo}</Icono>
      <span className="redes-nombre">{cuenta ? <>{r.nombre}<span className="redes-cuenta">{cuenta}</span></> : <span className="redes-cuenta">{r.nombre}</span>}</span></a></li>; })}</ul>
  </footer>;
}

/** Solo los íconos, para el ingreso. */
export function IconosRedes() {
  const { lista } = useRedes();
  if (!lista.length) return null;
  return <nav className="redes-chicas" aria-label="Redes de la peña">{lista.map((r) => <a key={r.id} href={r.enlace} target="_blank" rel="noopener noreferrer" aria-label={r.nombre} title={r.nombre}><Icono>{r.dibujo}</Icono></a>)}</nav>;
}
