import { type ReactNode, useEffect, useState } from "react";

/** Barra de arriba. En el celular se esconde al bajar y vuelve apenas se sube; en computadora queda fija. */
export function Cabecera({ children }: { children: ReactNode }) {
  const [oculta, setOculta] = useState(false);
  useEffect(() => {
    // Se recorta a los límites de la página: el rebote de iPhone no cuenta como subir o bajar.
    const leer = () => Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight));
    let antes = leer();
    const mirar = () => {
      const y = leer();
      if (y > 80 && Math.abs(y - antes) < 8) return;
      setOculta(y > 80 && y > antes);
      antes = y;
    };
    addEventListener("scroll", mirar, { passive: true });
    return () => removeEventListener("scroll", mirar);
  }, []);
  return <header className="cabecera" data-oculta={oculta || undefined}>{children}</header>;
}
