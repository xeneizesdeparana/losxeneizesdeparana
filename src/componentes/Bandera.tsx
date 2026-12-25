import { useEffect, useRef } from "react";

const AZUL = "#22396b", ORO = "#f9be3d";
/** Viento de fondo: la bandera nunca baja de acá. */
const BRISA = 0.4;

/**
 * Bandera de la peña dibujada en columnas que se desplazan como tela.
 * Flamea siempre y con más fuerza cuando se la toca. Fuera de la vista, descansa.
 * Con movimiento reducido queda quieta.
 */
export function Bandera({ className = "", escudo = 0.6 }: { className?: string; escudo?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const lienzo = ref.current!, ctx = lienzo.getContext("2d")!;
    const tela = document.createElement("canvas"), t = tela.getContext("2d")!;
    const quieta = matchMedia("(prefers-reduced-motion: reduce)");
    const imagen = new Image();
    let viento = quieta.matches ? 0 : 1, fase = 1.2, antes = 0, cuadro = 0;

    const amplitud = () => lienzo.height * 0.034;
    function preparar() {
      const e = Math.min(devicePixelRatio, 2);
      lienzo.width = tela.width = Math.max(1, Math.round(lienzo.clientWidth * e));
      lienzo.height = tela.height = Math.max(1, Math.round(lienzo.clientHeight * e));
      const { width: w, height: h } = tela;
      t.fillStyle = AZUL; t.fillRect(0, 0, w, h);
      t.fillStyle = ORO; t.fillRect(0, h * 0.31, w, h * 0.38);
      if (imagen.complete && imagen.naturalWidth) {
        const r = imagen.naturalWidth / imagen.naturalHeight;
        const alto = Math.min(h * escudo, (w * 0.72) / r);
        t.imageSmoothingQuality = "high";
        t.drawImage(imagen, (w - alto * r) / 2, (h - alto) / 2, alto * r, alto);
      }
      dibujar();
    }
    function dibujar() {
      const { width: w, height: h } = lienzo, a = amplitud(), paso = 2;
      for (let x = 0; x < w; x += paso) {
        const u = x / w, suelta = 0.35 + 0.65 * u;
        const onda = Math.sin(u * 7.5 - fase) + 0.45 * Math.sin(u * 13 - fase * 1.6 + 1);
        const pendiente = Math.cos(u * 7.5 - fase) + 0.58 * Math.cos(u * 13 - fase * 1.6 + 1);
        // Se dibuja con margen para que el borde de la tela nunca se vea.
        ctx.drawImage(tela, x, 0, paso, h, x, onda * a * suelta - 2 * a, paso, h + 4 * a);
        // Solo sombra en los pliegues: una luz blanca encima mancha el escudo.
        ctx.fillStyle = `rgb(4 14 38 / ${Math.max(0, 0.12 - pendiente * 0.13) * suelta})`;
        ctx.fillRect(x, 0, paso, h);
      }
    }
    function animar(ahora: number) {
      const dt = Math.min(50, ahora - (antes || ahora));
      antes = ahora;
      fase += dt * 0.0042 * viento;
      viento = BRISA + (viento - BRISA) * Math.exp(-dt / 2600);
      dibujar();
      cuadro = requestAnimationFrame(animar);
    }
    function soplar(fuerza: number) {
      if (quieta.matches) return;
      viento = Math.min(1.3, viento + fuerza);
      if (!cuadro) { antes = 0; cuadro = requestAnimationFrame(animar); }
    }
    const alMover = (e: PointerEvent) => soplar(Math.min(0.08, Math.hypot(e.movementX, e.movementY) / 400));
    const alTocar = () => soplar(0.8);

    imagen.onload = preparar;
    imagen.src = `${import.meta.env.BASE_URL}escudo.png`;
    const tamano = new ResizeObserver(preparar);
    tamano.observe(lienzo);
    lienzo.addEventListener("pointermove", alMover);
    lienzo.addEventListener("pointerdown", alTocar);
    const vista = new IntersectionObserver(([x]) => {
      if (x.isIntersecting) return soplar(0);
      cancelAnimationFrame(cuadro);
      cuadro = 0;
    });
    vista.observe(lienzo);
    return () => {
      cancelAnimationFrame(cuadro);
      tamano.disconnect();
      vista.disconnect();
      lienzo.removeEventListener("pointermove", alMover);
      lienzo.removeEventListener("pointerdown", alTocar);
    };
  }, [escudo]);
  return <canvas ref={ref} className={`bandera ${className}`} aria-hidden />;
}
