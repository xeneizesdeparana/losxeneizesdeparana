import { type FormEvent, useEffect, useRef, useState } from "react";
import { useAccion } from "../datos/accion.ts";
import { donar } from "../servicios/donaciones.ts";
import type { Noticia } from "../tipos.ts";
import { Aviso, Boton, Campo } from "./Basicos.tsx";

export function BotonDonar({ n }: { n: Noticia }) {
  const [abierto, setAbierto] = useState(false);
  return <><Boton onClick={() => setAbierto(true)}>Donar<span className="sr-only">: {n.titulo}</span></Boton>
    {abierto && <Dialogo n={n} cerrar={() => setAbierto(false)} />}</>;
}

function Dialogo({ n, cerrar }: { n: Noticia; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null), { ocupado, error, hacer } = useAccion(), [yendo, setYendo] = useState(false);
  useEffect(() => { dialogo.current?.showModal(); }, []);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const importe = Number(new FormData(e.currentTarget).get("importe"));
    // El botón queda ocupado hasta que el navegador salga hacia Mercado Pago.
    if (await hacer(() => donar(n.id, importe))) setYendo(true);
  }
  return <dialog ref={dialogo} className="dialogo" aria-labelledby={`d-${n.id}`} onClose={cerrar}>
    <h3 id={`d-${n.id}`} className="titulo text-2xl">Donar a la peña</h3>
    <form onSubmit={enviar} className="grid gap-4">
      <Campo etiqueta="¿Cuánto querés donar, en pesos?" name="importe" type="number" inputMode="decimal" min="0.01" max="99999999" step="0.01" placeholder="0" required autoFocus
        ayuda="El monto que quieras. Lo pagás en Mercado Pago y no se descuenta de tus cuotas." />
      {error && <Aviso>{error}</Aviso>}
      <div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={ocupado || yendo} data-mp-checkout-cta="checkout-pro">{ocupado || yendo ? "Abriendo Mercado Pago" : "Seguir a Mercado Pago"}</Boton>
        <Boton variante="texto" onClick={() => dialogo.current?.close()}>Cancelar</Boton></div>
    </form></dialog>;
}
