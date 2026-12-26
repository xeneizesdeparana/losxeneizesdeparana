import { type RefObject, useEffect, useRef, useState } from "react";
import { Camiseta, ponerModo, proximosModos } from "../componentes/Modo.tsx";
import { ALTO, CENTRO, GOLPES, Hincha, LIENZO, PASOS, type Partes, type Tipo, ZANCADA, partes, posar } from "./Hinchas.tsx";

const CANCION = `${import.meta.env.BASE_URL}desfile.mp3`;
/** De adelante hacia atrás: en este orden entran y en este orden se tiran. */
const FILA: Tipo[] = ["paraguas", "bombo", "trompeta", "bandera"];

/* La coreografía, en segundos de la canción (dura 18,8). Nadie corre: el paso es siempre el mismo y
   lo que sobra se festeja. El primero se tira antes de que termine y el segundo, un segundo después. */
const DURA = 18.8, DESDE = 0.25, ENTRADA = 0.75, AGACHE = 0.28, VUELO = 1.05, ARRANQUE = 0.45, REMATE = 0.4;
/** Antes de ese momento, ese hincha no se tira. */
const SALTOS = [DURA - AGACHE - VUELO, DURA + 1, 0, 0];

const recorte = (p: number) => Math.min(1, Math.max(0, p));
const suave = (p: number) => { const q = recorte(p); return q * q * (3 - 2 * q); };
const mezcla = (a: number, b: number, p: number) => a + (b - a) * p;

interface Actor { svg: SVGSVGElement; prenda: HTMLElement; luz: HTMLElement; partes: Partes; entro: number; x: number; ciclo: number; salto: number; llego: boolean }

/**
 * Cuatro hinchas suben al borde del recuadro, caminan festejando y se tiran de a uno hacia el botón
 * de los colores convertidos en camiseta: así se entiende para qué sirve. No tapan ni frenan el ingreso.
 */
export function Desfile() {
  const escena = useRef<HTMLDivElement>(null), reloj = useRef(0), eligio = useRef(false);
  const [fin, setFin] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  // Cada uno lleva la camiseta del tema que va a poner. El último deja el que ya estaba.
  const [modos] = useState(proximosModos);
  const { audio, suena, alternar } = useCancion(!fin, reloj);

  useEffect(() => {
    if (fin) return;
    const caja = escena.current!, recuadro = caja.parentElement!, boton = recuadro.querySelector<HTMLElement>("[data-camiseta]")!;
    const actores: Actor[] = [...caja.children].map((c) => {
      const svg = c.querySelector<SVGSVGElement>("[data-hincha]")!;
      return { svg, prenda: c.querySelector<HTMLElement>(".desfile-camiseta")!, luz: c.querySelector<HTMLElement>(".desfile-luz")!, partes: partes(svg), entro: -1, x: 0, ciclo: 0, salto: Infinity, llego: false };
    });
    // Lo que lleva caminado el primero, la marcha de la fila (0 a 1) y dónde frenan todos a festejar.
    let hecho = 0, marcha = 0, tranco = 1, frenos: { en: number; dura: number }[] | undefined;
    let cambia = true, cuadro = 0, antes = 0;
    const elegir = () => { cambia = false; eligio.current = true; };
    boton.addEventListener("click", elegir);
    reloj.current = 0;

    const paso = (ahora: number) => {
      cuadro = requestAnimationFrame(paso);
      // Si la pestaña queda atrás, el desfile espera en vez de saltar. Si hay canción, la sigue.
      const a = audio.current, real = Math.min(0.05, antes ? (ahora - antes) / 1000 : 0); antes = ahora;
      const desfase = a && !a.paused && a.currentTime > 0 ? a.currentTime - reloj.current : 0;
      // Si la volvieron a poner desde el principio, va por su cuenta.
      const sigue = Math.abs(desfase) < 1 ? desfase : 0;
      const dt = Math.max(0, real + Math.max(-real, Math.min(0.02, sigue * 0.08))), t = reloj.current += dt;

      const marco = recuadro.getBoundingClientRect(), b = boton.getBoundingClientRect();
      const k = Math.min(0.48, Math.max(0.3, (marco.top + scrollY - 6) / ALTO));
      const ix = b.left + b.width / 2 - marco.left, iy = b.top + b.height / 2 - marco.top;
      const inicio = 34 * k + 14, borde = ix - 62 * k - 22, largo = borde - inicio, separa = Math.min(172 * k, largo / 3.2), vel = (ZANCADA * k * PASOS) / 2;
      if (t >= DESDE + ENTRADA) {
        if (!frenos) {
          const resta = SALTOS[0] - t - REMATE, libre = (resta - largo / vel) / 2 - ARRANQUE;
          // En pantallas anchas alarga apenas el paso, sin apurar las piernas, para llegar con el final de la canción.
          tranco = Math.min(1.13, Math.max(1, largo / vel / (resta - ARRANQUE)));
          frenos = libre > 0.6 ? [0.42, 0.8].map((p) => ({ en: largo * p, dura: Math.min(3.2, libre) })) : [];
        }
        const freno = frenos.find((f) => f.dura > 0 && hecho >= f.en);
        if (freno) freno.dura -= dt;
        marcha = recorte(marcha + (freno ? -dt : dt) / ARRANQUE);
        hecho += vel * tranco * suave(marcha) * dt;
      }

      actores.forEach((h, i) => {
        if (h.llego) return;
        const { svg, prenda, luz } = h, camino = hecho - separa * i;
        if (h.entro < 0) { if (t < DESDE || (i > 0 && camino + vel * tranco * ENTRADA < 0)) return; h.entro = t; h.ciclo = i * 0.27; }
        // Cada uno con su tiempo, para que no se muevan como soldados.
        const pose = { t: t + i * 0.13, ciclo: h.ciclo, andar: 0, festejo: 0, agache: 0, aire: 0, alienta: suave((t - DURA + 0.2) / 0.7) };
        const q = recorte((t - h.entro) / ENTRADA);
        if (q < 1) {
          // Trepa desde atrás del recuadro y cae parado sobre el borde.
          h.x = mezcla(inicio - 18 * k, inicio, q);
          svg.style.zIndex = q < 0.62 ? "-1" : "2";
          pose.aire = 1 - suave((q - 0.55) / 0.45); pose.agache = suave((q - 0.8) / 0.2);
          posicionar(svg, h.x, mezcla(ALTO * k * 1.05, 0, q) - Math.sin(Math.PI * q) * 90 * k, k);
        } else if (t < h.salto + AGACHE) {
          const x = Math.max(h.x, Math.min(borde, inicio + camino)), ritmo = dt ? (x - h.x) / dt / (ZANCADA * k * PASOS / 2) : 0;
          h.x = x; pose.andar = Math.min(1.13, ritmo);
          if (x >= borde && h.salto === Infinity) h.salto = Math.max(t + REMATE, SALTOS[i]);
          if (pose.andar > 0.02) h.ciclo += (PASOS / 2) * dt;
          pose.ciclo = h.ciclo;
          pose.festejo = 1 - suave(pose.andar / 0.5);
          pose.agache = Math.max(1 - suave((t - h.entro - ENTRADA) / 0.25), suave((t - h.salto) / AGACHE));
          const brinco = Math.abs(Math.sin(pose.t * Math.PI * GOLPES)) * 11 * k * pose.festejo * (1 - pose.agache);
          posicionar(svg, x, -brinco, k);
        } else {
          const v = recorte((t - h.salto - AGACHE) / VUELO), cx = mezcla(h.x, ix, suave(v) * 0.35 + v * 0.65);
          const cy = mezcla(CENTRO * k, iy, v * v * 0.55 + v * 0.45) - Math.sin(Math.PI * v) * 85 * k, cambio = suave((v - 0.36) / 0.16), brillo = recorte((v - 0.34) / 0.3);
          pose.aire = suave(v / 0.18); pose.agache = 1 - pose.aire;
          posicionar(svg, cx, cy - CENTRO * k, k, 360 * suave(v / 0.62), mezcla(1, 0.6, suave((v - 0.12) / 0.4)), 1 - cambio);
          prenda.style.opacity = String(cambio);
          prenda.style.transform = `translate(${cx}px,${cy}px) translate(-50%,-50%) rotate(${360 * (suave(v / 0.62) + suave((v - 0.4) / 0.55))}deg) scale(${mezcla(5.6 * k, 1, suave((v - 0.5) / 0.5))})`;
          luz.style.opacity = String(brillo > 0 && brillo < 1 ? 1 - brillo : 0); luz.style.transform = `translate(${cx}px,${cy}px) translate(-50%,-50%) scale(${0.3 + brillo * 1.1})`;
          if (v === 1) {
            h.llego = true; prenda.style.opacity = "0";
            if (cambia) ponerModo(modos[i], false);
            boton.animate([{ scale: 1 }, { scale: 1.7, offset: 0.3 }, { scale: 0.86, offset: 0.6 }, { scale: 1.12, offset: 0.8 }, { scale: 1 }], { duration: 620, easing: "ease-out" });
            if (i === FILA.length - 1) setFin(true);
            return;
          }
        }
        posar(FILA[i], h.partes, pose);
      });
    };
    cuadro = requestAnimationFrame(paso);
    return () => {
      cancelAnimationFrame(cuadro);
      boton.removeEventListener("click", elegir);
    };
  }, [fin]);
  // Si entró a mitad del desfile, la app se abre con el tema que tenía, salvo que haya elegido otro.
  useEffect(() => () => { if (!eligio.current) ponerModo(modos[modos.length - 1], false); }, [modos]);

  if (fin) return null;
  return <>
    <div ref={escena} className="desfile" aria-hidden>
      {FILA.map((tipo, i) => <div key={tipo}><Hincha tipo={tipo} colores={modos[i].camiseta} /><div className="desfile-luz" /><div className="desfile-camiseta"><Camiseta colores={modos[i].camiseta} /></div></div>)}
    </div>
    <button type="button" className="icono parlante" data-parlante aria-label={suena ? "Silenciar la canción" : "Escuchar la canción"} title={suena ? "Silenciar" : "Escuchar"} onClick={alternar}>
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3.5 9.5v5h3.7L12.500 19V5L7.200 9.500Z" fill="currentColor" />{suena ? <path d="M16 9a4.200 4.200 0 0 1 0 6M18.700 6.300a8 8 0 0 1 0 11.400" /> : <path d="m16.500 9.500 5 5m0-5-5 5" />}</svg></button>
  </>;
}

/** El dibujo tiene el piso en y = 0; acá se lo apoya sobre el borde del recuadro. */
function posicionar(svg: SVGSVGElement, x: number, y: number, k: number, giro = 0, escala = 1, visible = 1) {
  svg.style.width = `${LIENZO.ancho * k}px`; svg.style.height = `${LIENZO.alto * k}px`; svg.style.opacity = String(visible);
  svg.style.transformOrigin = `${LIENZO.x * k}px ${(LIENZO.y + CENTRO) * k}px`;
  svg.style.transform = `translate(${x - LIENZO.x * k}px,${y - LIENZO.y * k}px) rotate(${giro}deg) scale(${escala})`;
}

/**
 * Los navegadores no dejan que una página suene sola: se intenta al abrir y, si no se puede,
 * arranca con el primer toque o tecla, en la parte que va el desfile. Si la persona la silenció,
 * queda silenciada.
 */
function useCancion(activa: boolean, reloj: RefObject<number>) {
  const audio = useRef<HTMLAudioElement | null>(null), [suena, setSuena] = useState(false);
  const sonar = () => {
    const a = audio.current;
    if (!a) return;
    // Terminada su parte, si la piden de nuevo suena desde el principio.
    if (reloj.current < DURA && Math.abs(a.currentTime - reloj.current) > 0.15) a.currentTime = reloj.current;
    return a.play();
  };
  useEffect(() => {
    if (!activa) return;
    const a = audio.current = new Audio(CANCION);
    a.volume = 0.7; a.preload = "auto";
    a.onplaying = () => setSuena(true); a.onpause = () => setSuena(false);
    let quiere = true, seguir = false;
    try { quiere = localStorage.getItem("cancion") !== "no"; } catch { /* se prueba igual */ }
    const eventos = ["pointerup", "keydown"] as const;
    const soltar = () => eventos.forEach((e) => removeEventListener(e, primerToque));
    const primerToque = (e: Event) => { soltar(); if (!(e.target as Element | null)?.closest?.("[data-parlante]") && reloj.current < DURA) sonar()?.catch(() => {}); };
    if (quiere) a.play().catch(() => { if (audio.current === a) eventos.forEach((e) => addEventListener(e, primerToque)); });
    const mirar = () => { if (document.hidden) { seguir = !a.paused; a.pause(); } else if (seguir) sonar()?.catch(() => {}); };
    document.addEventListener("visibilitychange", mirar);
    return () => {
      soltar(); document.removeEventListener("visibilitychange", mirar); a.onplaying = a.onpause = null; audio.current = null;
      // Baja de a poco en lugar de cortarse.
      const baja = setInterval(() => { if (a.paused || a.volume <= 0.05) { a.pause(); clearInterval(baja); } else a.volume -= 0.05; }, 40);
    };
  }, [activa]);
  function alternar() {
    const encender = audio.current?.paused ?? false;
    if (encender) sonar()?.catch(() => {}); else audio.current?.pause();
    try { localStorage.setItem("cancion", encender ? "si" : "no"); } catch { /* dura hasta cerrar */ }
  }
  return { audio, suena, alternar };
}
