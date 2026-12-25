import { type ButtonHTMLAttributes, type ReactNode, useId } from "react";

export function Boton({ ocupado, variante = "lleno", children, ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { ocupado?: boolean; variante?: "lleno" | "linea" | "texto" }) {
  return <button type="button" {...p} disabled={ocupado || p.disabled} aria-busy={ocupado || undefined}
    className={`boton boton-${variante} ${p.className ?? ""}`}>{children}</button>;
}

export function Aviso({ tipo = "error", children }: { tipo?: "error" | "info"; children: ReactNode }) {
  return <p role={tipo === "error" ? "alert" : "status"}
    className={`border-l-6 px-4 py-3 ${tipo === "error" ? "border-rojo bg-rojo/10" : "border-oro bg-oro/25"}`}>{children}</p>;
}

export function Campo({ etiqueta, ayuda, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; ayuda?: string }) {
  const id = useId();
  return <div className="grid content-start gap-1.5">
    <label htmlFor={id} className="font-semibold">{etiqueta}</label>
    <input id={id} aria-describedby={ayuda ? `${id}-a` : undefined} className="campo" {...p} />
    {ayuda && <p id={`${id}-a`} className="text-sm text-azul/75">{ayuda}</p>}
  </div>;
}

export function Tilde({ children, ...p }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <label className="tilde"><input type="checkbox" {...p} /><span>{children}</span></label>;
}

export function Selector({ etiqueta, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement> & { etiqueta: string }) {
  const id = useId();
  return <div className="grid content-start gap-1.5"><label htmlFor={id} className="font-semibold">{etiqueta}</label>
    <select id={id} className="campo" {...p}>{children}</select></div>;
}

export function Espera({ texto }: { texto: string }) {
  return <div role="status" className="grid min-h-dvh place-content-center justify-items-center gap-4">
    <span className="franja" aria-hidden /><span>{texto}</span></div>;
}

export function Area({ etiqueta, ayuda, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { etiqueta: string; ayuda?: string }) {
  const id = useId();
  return <div className="grid gap-1.5"><label htmlFor={id} className="font-semibold">{etiqueta}</label>
    <textarea id={id} aria-describedby={ayuda ? `${id}-a` : undefined} className="campo" {...p} />
    {ayuda && <p id={`${id}-a`} className="text-sm text-azul/75">{ayuda}</p>}</div>;
}

/** Segundo paso antes de algo que no tiene vuelta atrás. */
export function Confirmar({ pregunta, detalle, boton, ocupado, aceptar, cancelar }: { pregunta: string; detalle: string; boton: string; ocupado: boolean; aceptar: () => void; cancelar: () => void }) {
  return <div className="grid gap-3 border-t-2 border-azul/20 pt-5"><p><strong>{pregunta}</strong> {detalle}</p>
    <div className="flex flex-wrap gap-3"><Boton ocupado={ocupado} onClick={aceptar}>{boton}</Boton><Boton variante="texto" autoFocus onClick={cancelar}>Cancelar</Boton></div></div>;
}
