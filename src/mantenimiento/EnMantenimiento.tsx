import { Link } from "react-router-dom";
import { Boton } from "../componentes/Basicos.tsx";
import { Hoja } from "../paginas/Acceso.tsx";
import { supabase } from "../servicios/supabase.ts";

// Cada línea con su largo, en el orden en que se marca una cancha: contorno, mitad, círculo y áreas.
const LINEAS: [string, number][] = [
  ["M12 12H308V148H12Z", 864], ["M160 12V148", 136], ["M184 80A24 24 0 1 1 136 80A24 24 0 1 1 184 80", 150.8],
  ["M12 40H54V120H12", 164], ["M12 62H28V98H12", 68], ["M54 66A18 18 0 0 1 54 94", 32.1],
  ["M308 40H266V120H308", 164], ["M308 62H292V98H308", 68], ["M266 66A18 18 0 0 0 266 94", 32.1],
];
const TOTAL = LINEAS.reduce((t, [, largo]) => t + largo, 0), VUELTA = "18s", MARCANDO = .88; // el resto queda terminada
const TRAZOS = LINEAS.map(([d, largo], i) => {
  const antes = LINEAS.slice(0, i).reduce((t, [, l]) => t + l, 0), a = (antes / TOTAL) * MARCANDO, b = ((antes + largo) / TOTAL) * MARCANDO;
  return { d, tiempos: i ? `0;${a.toFixed(4)};${b.toFixed(4)};1` : `0;${b.toFixed(4)};1`, valores: i ? "1;1;0;0" : "1;0;0" };
});

/** La cancha se va marcando sola, con el carrito de la cal adelante. */
function Marcado() {
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  return <svg className="marcado" viewBox="0 0 320 160" aria-hidden>
    <path className="marcado-pasto" d="M0 0H40V160H0ZM80 0H120V160H80ZM160 0H200V160H160ZM240 0H280V160H240Z" />
    <g fill="none" stroke="currentColor">{TRAZOS.map(({ d, tiempos, valores }) => <g key={d}><path d={d} opacity=".22" />
      <path d={d} strokeWidth="3" pathLength="1" strokeDasharray="1 1">
        {!quieto && <animate attributeName="stroke-dashoffset" values={valores} keyTimes={tiempos} dur={VUELTA} repeatCount="indefinite" />}</path></g>)}</g>
    {!quieto && <g><rect x="-7" y="-5" width="14" height="10" rx="1.5" fill="currentColor" /><circle r="2.4" fill="var(--fondo)" />
      <animateMotion path={LINEAS.map(([d]) => d).join("")} rotate="auto" calcMode="linear" keyPoints="0;1;1" keyTimes={`0;${MARCANDO};1`} dur={VUELTA} repeatCount="indefinite" /></g>}
  </svg>;
}

export function EnMantenimiento({ titulo, texto, conSesion }: { titulo: string; texto: string; conSesion: boolean }) {
  return <Hoja titulo={titulo}><div className="grid gap-5">
    <Marcado />
    <p className="text-lg whitespace-pre-line wrap-anywhere">{texto}</p>
    <p className="text-suave">Cuando terminemos, la app se abre sola.</p>
    {conSesion ? <Boton variante="texto" onClick={() => supabase.auth.signOut({ scope: "local" })}>Salir de mi cuenta</Boton>
      : <Link to="/ingresar" state={{ general: true }} className="enlace">Soy de la administración general</Link>}
  </div></Hoja>;
}
