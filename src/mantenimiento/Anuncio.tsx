import { useEffect, useRef } from "react";
import { Boton } from "../componentes/Basicos.tsx";

/** El aviso en pantalla. */
export function Anuncio({ titulo, texto, cerrar }: { titulo: string; texto: string; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialogo.current?.open) dialogo.current?.showModal(); }, []);
  return <dialog ref={dialogo} className="anuncio" aria-labelledby="t-anuncio" onClose={cerrar}>
    <div className="anuncio-franja" data-invertido><img src={`${import.meta.env.BASE_URL}escudo.png`} alt="" width="560" height="454" />
      <h2 id="t-anuncio" className="titulo relative text-4xl wrap-anywhere sm:text-5xl">{titulo}</h2></div>
    <div className="anuncio-cuerpo"><p className="text-lg whitespace-pre-line wrap-anywhere">{texto}</p>
      <Boton autoFocus onClick={() => dialogo.current?.close()}>Entendido</Boton></div>
  </dialog>;
}
