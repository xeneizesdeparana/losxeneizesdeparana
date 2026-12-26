import { useId } from "react";

const dos = (n: number) => String(n).padStart(2, "0");
const HORAS = Array.from({ length: 24 }, (_, h) => dos(h)), MINUTOS = Array.from({ length: 12 }, (_, m) => dos(m * 5));

/** Hora de 00:00 a 23:55. El campo del navegador muestra a. m. y p. m. según el idioma de cada dispositivo. */
export function Hora({ etiqueta, valor, cambiar, obligatoria }: { etiqueta: string; valor: string; obligatoria?: boolean; cambiar: (v: string) => void }) {
  const id = useId(), [h = "", m = ""] = valor.split(":");
  return <div role="group" aria-labelledby={id} className="grid content-start gap-1.5">
    <span id={id} className="font-semibold">{etiqueta}</span>
    <div className="flex items-center gap-2">
      <select className="campo" aria-label="Hora" value={h} onChange={(e) => cambiar(e.target.value && `${e.target.value}:${m || "00"}`)}>
        {!obligatoria && <option value="">--</option>}{HORAS.map((x) => <option key={x}>{x}</option>)}</select><b aria-hidden>:</b>
      <select className="campo" aria-label="Minutos" value={m} disabled={!h} onChange={(e) => cambiar(`${h}:${e.target.value}`)}>
        {!h && <option value="">--</option>}{MINUTOS.map((x) => <option key={x}>{x}</option>)}</select></div></div>;
}
