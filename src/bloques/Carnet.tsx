import { type PointerEvent, useEffect, useRef, useState } from "react";
import { config } from "../comun/config.ts";
import { fechaCorta, numeroSocio } from "../comun/formato.ts";
import { Boton } from "../componentes/Basicos.tsx";
import { Foto } from "../componentes/Foto.tsx";
import { useDatos } from "../datos/Datos.tsx";

const Escudo = () => <img src={`${import.meta.env.BASE_URL}escudo.png`} alt="" width="560" height="454" draggable={false} />;

const SIN_CARNET = {
  suspendido: { titulo: "Tu afiliación está suspendida", texto: "Mientras siga así, no podés usar el carnet. Hablá con la administración de la peña para saber el motivo y cómo volver a activarla." },
  baja: { titulo: "Tu afiliación está dada de baja", texto: "Por eso ya no tenés carnet. Si creés que es un error o querés volver a la peña, hablá con la administración." },
};

/** Solo lo tiene quien está activo. Al resto se le explica por qué no lo ve. */
export function Carnet() {
  const { afiliado: a, recargar } = useDatos();
  // La administración pudo cambiar el estado con la app abierta: se vuelve a leer al entrar.
  useEffect(() => { recargar(); }, [recargar]);
  if (a.estado === "activo") return <Tarjeta />;
  const { titulo, texto } = SIN_CARNET[a.estado];
  return <div className="hoja" role="status"><h2 className="titulo text-4xl text-acento">{titulo}</h2><p className="max-w-prose">{texto}</p></div>;
}

/** Se da vuelta deslizando para cualquiera de los dos lados, o con el botón. */
function Tarjeta() {
  const { afiliado: a, cuotas } = useDatos();
  const [giro, setGiro] = useState(0), [arrastre, setArrastre] = useState<number>(), desde = useRef<number>(undefined);
  const dorso = (giro / 180) % 2 !== 0;
  const debe = cuotas.some((c) => c.estado === "vencida"), largo = a.nombre.length + a.apellido.length > 30;

  function mover(e: PointerEvent<HTMLDivElement>) {
    if (desde.current === undefined) return;
    setArrastre(Math.max(-1, Math.min(1, (e.clientX - desde.current) / e.currentTarget.clientWidth)));
  }
  function soltar() {
    if (desde.current === undefined) return;
    desde.current = undefined;
    if (arrastre && Math.abs(arrastre) > 0.18) setGiro(giro + Math.sign(arrastre) * 180);
    setArrastre(undefined);
  }
  return <>
    <div className="carnet" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); desde.current = e.clientX; }}
      onPointerMove={mover} onPointerUp={soltar} onPointerCancel={() => { desde.current = undefined; setArrastre(undefined); }}>
      <div className="carnet-hoja" data-arrastra={arrastre !== undefined || undefined} style={{ transform: `rotateY(${giro + (arrastre ?? 0) * 180}deg)` }}>
        <div className="carnet-cara" inert={dorso}>
          <div className="carnet-arriba"><Escudo /><p className="titulo">{config.pena}</p>
            <p className={`carnet-estado ${debe ? "carnet-debe" : ""}`}>{debe ? "Cuotas impagas" : "Al día"}</p></div>
          <Foto a={a} />
          <p className={`carnet-nombre titulo ${largo ? "carnet-largo" : ""}`}><span>{a.nombre}</span> <span>{a.apellido}</span></p>
          <div className="carnet-abajo"><p><span>Afiliado</span><span className="titulo tabular-nums">{numeroSocio(a.numero_afiliado)}</span></p>
            <p><span className="carnet-activo">Activo</span><span>{a.categorias.nombre}</span><span>Desde el {fechaCorta(a.fecha_alta)}</span></p></div>
        </div>
        <div className="carnet-cara carnet-dorso" inert={!dorso}>
          <Escudo />
          <div><p className="titulo">Dorso del carnet</p>
            <p>Texto de prueba. Este lado está reservado para lo que decida la peña.</p></div>
        </div>
      </div>
    </div>
    <p className="text-center">Deslizá el carnet hacia un costado para darlo vuelta.</p>
    <Boton variante="linea" className="justify-self-center!" onClick={() => setGiro(giro - 180)}>{dorso ? "Ver frente" : "Ver dorso"}</Boton>
  </>;
}
