import { useEffect, useRef } from "react";
import { Boton } from "../componentes/Basicos.tsx";

const CLAVE = "aviso-visto";
/** Cada aviso se muestra una vez por dispositivo. */
export function vistoAntes(id: string) { try { return localStorage.getItem(CLAVE) === id; } catch { return false; } }

/** El aviso en pantalla. Sin "id" es una vista previa y no se recuerda. */
export function Anuncio({ id, titulo, texto, cerrar }: { id?: string; titulo: string; texto: string; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialogo.current?.open) dialogo.current?.showModal(); }, []);
  function alCerrar() {
    if (id) try { localStorage.setItem(CLAVE, id); } catch { /* sin almacenamiento, vuelve a salir al abrir */ }
    cerrar();
  }
  return <dialog ref={dialogo} className="anuncio" aria-labelledby="t-anuncio" onClose={alCerrar}>
    <div className="anuncio-franja" data-invertido><img src={`${import.meta.env.BASE_URL}escudo.png`} alt="" width="560" height="454" />
      <h2 id="t-anuncio" className="titulo relative text-4xl wrap-anywhere sm:text-5xl">{titulo}</h2></div>
    <div className="anuncio-cuerpo"><p className="text-lg whitespace-pre-line wrap-anywhere">{texto}</p>
      <Boton autoFocus onClick={() => dialogo.current?.close()}>Entendido</Boton></div>
  </dialog>;
}
