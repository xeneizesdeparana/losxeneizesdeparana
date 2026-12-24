import { useState } from "react";
import { mensaje } from "../comun/errores.ts";

/** Estado de un formulario: ocupado, error y aviso de que se guardó. */
export function useAccion() {
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState(""), [listo, setListo] = useState("");
  async function hacer(tarea: () => Promise<unknown>, alTerminar = "") {
    setOcupado(true); setError(""); setListo("");
    try { await tarea(); setListo(alTerminar); return true; } catch (e) { setError(mensaje(e)); return false; } finally { setOcupado(false); }
  }
  return { ocupado, error, listo, hacer };
}
