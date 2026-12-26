import type { CSSProperties, Ref } from "react";

/**
 * Los hinchas, dibujados por partes para poder moverlos. El piso está en y = 0 y la cadera en
 * x = 0; miden unas 245 unidades y llegan a ALTO con lo que llevan. "posar" ubica cada parte.
 */
export type Tipo = "paraguas" | "bombo" | "trompeta" | "bandera";
export const ALTO = 315, CENTRO = -118;
/** Tamaño del dibujo y dónde queda, adentro, el punto entre los pies. */
export const LIENZO = { ancho: 220, alto: 266, x: 80, y: 262 };
const AZUL = "#2c62c9", AZUL_SOMBRA = "#1f4aa3", TINTA = "#1b1a2b";
const PANTALON: Record<Tipo, [string, string]> = { paraguas: ["#e9edf6", "#c3cbdd"], bombo: ["#8f9bb3", "#6f7b95"], trompeta: ["#7fa3dc", "#5f83c0"], bandera: ["#6f95d6", "#5075b8"] };
const TEZ: Record<Tipo, [string, string]> = { paraguas: ["#e2a077", "#c98359"], bombo: ["#f0b48c", "#dd9870"], trompeta: ["#f0b48c", "#dd9870"], bandera: ["#f4c09c", "#e0a27d"] };
const ORO = "#ffc83a", ORO_SOMBRA = "#d8921a", PELO = "#4a2a1c";

export function Hincha({ tipo, colores: [tela, arriba, abajo], ref, style }: { tipo: Tipo; colores: readonly string[]; ref?: Ref<SVGSVGElement>; style?: CSSProperties }) {
  const borde = tela === "#ffffff" ? arriba : arriba === "#ffffff" ? abajo : arriba;
  const [PIEL, PIEL_SOMBRA] = TEZ[tipo], [JEAN, JEAN_SOMBRA] = PANTALON[tipo];
  return <svg ref={ref} data-hincha viewBox="-80 -262 220 266" style={style} overflow="visible" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <defs><clipPath id={`torso-${tipo}`}><path d={TORSO} /></clipPath></defs>
    <g data-p="todo">
      {tipo === "paraguas" && <g data-p="paraguas"><Paraguas /></g>}
      {tipo === "bandera" && <g data-p="bandera"><Pano /></g>}
      <g data-p="brazo-lejos"><path data-p="codo-lejos" fill="none" stroke={PIEL_SOMBRA} strokeWidth="11.5" /><path data-p="manga-lejos" fill="none" stroke={tela} strokeWidth="19" /><path data-p="manga-lejos-2" fill="none" stroke="#0b1838" strokeOpacity=".22" strokeWidth="19" />{tipo !== "trompeta" && <circle data-p="puno-lejos-solo" r="8.5" fill={PIEL_SOMBRA} />}</g>
      <path data-p="pierna-lejos" fill="none" stroke={JEAN_SOMBRA} strokeWidth="19" />
      <g data-p="pie-lejos"><Zapatilla sombra /></g>
      <path data-p="pierna-cerca" fill="none" stroke={JEAN} strokeWidth="20.5" />
      <g data-p="pie-cerca"><Zapatilla /></g>
      <g data-p="cuerpo">
        <path d={TORSO} fill={tela} />
        <g clipPath={`url(#torso-${tipo})`}>
          <path d="M-34-50Q0-44 36-50v14Q0-30-34-36Z" fill={arriba} /><path d="M-34-37Q0-31 36-37v13Q0-18-34-24Z" fill={abajo} />
          <path d="M-34-80h15q-8 40-3 92h-14Z" fill="#0b1838" opacity=".16" /><path d="M-26 4Q0 12 28 4v8h-54Z" fill={borde} />
        </g>
        <path d="M-1-70 12-71 12-84-1-84Z" fill={PIEL_SOMBRA} stroke={PIEL_SOMBRA} strokeWidth="6" />
        {tipo === "bombo" && <path d="M-22-66Q8-40 26-20" fill="none" stroke="#5b3a24" strokeWidth="6" />}
        <path d="M-9-73Q5-61 19-73" fill="none" stroke={borde} strokeWidth="5" />
        <g data-p="cabeza">
          <Nuca tipo={tipo} />
          <path d="M-15-116C-16-86-6-76 7-76 22-76 29-87 28-100L27-118Z" fill={PIEL} />
          <circle data-p="cachete" cx="17" cy="-91" r="6" fill="#ec8f72" opacity=".75" />
          <ellipse cx="-9" cy="-95" rx="5" ry="6.5" fill={PIEL} /><path d="M-10-98q4 2 2 6" fill="none" stroke={PIEL_SOMBRA} strokeWidth="1.8" />
          <path d="M26-102q7 5 4 8-3 2-6 0" fill={PIEL} stroke={PIEL_SOMBRA} strokeWidth="1.6" />
          <g data-p="ojos-abiertos" fill={TINTA}><ellipse cx="11" cy="-101" rx="3" ry="4.4" /><ellipse cx="22" cy="-101" rx="2.6" ry="4.2" /></g>
          <path data-p="ojos-cerrados" d="M7-99q4-6 8 0M19-99q3-6 7 0" fill="none" stroke={TINTA} strokeWidth="2.6" />
          <Boca />
          <Gorro tipo={tipo} />
        </g>
        {tipo === "bombo" && <Bombo />}
        {tipo === "trompeta" && <g data-p="trompeta">
          <path d="M2 0H66" stroke={ORO} strokeWidth="5" /><rect x="22" y="1" width="40" height="17" rx="8.500" fill="none" stroke={ORO_SOMBRA} strokeWidth="4.500" />
          <path d="M31-7V20M39-7V20M47-7V20" stroke={ORO} strokeWidth="6.500" /><path d="M31-10h.1M39-10h.1M47-10h.1" stroke="#fff3c4" strokeWidth="6" />
          <path d="M56-3C74-3 82-8 90-19V19C82 8 74 3 56 3Z" fill={ORO} /><path d="M56 1C74 1 84 9 90 19 82 8 74 3 56 3Z" fill={ORO_SOMBRA} />
          <ellipse cx="90" cy="0" rx="6" ry="19" fill={ORO_SOMBRA} stroke="#ffe08a" strokeWidth="2.500" /><path d="M0-3.500V3.500" stroke="#fff3c4" strokeWidth="4" />
        </g>}
        {tipo === "trompeta" && <path data-p="dedos-lejos" d="M-6-6h12v12h-12Z" fill={PIEL_SOMBRA} stroke={PIEL_SOMBRA} strokeWidth="5" />}
        {tipo === "bombo" && <g data-p="maza"><path d="M-8 0H46" stroke="#7a4b2a" strokeWidth="4.5" /><circle cx="49" r="9" fill="#f6ead2" stroke="#d9c49a" strokeWidth="2" /></g>}
        <path data-p="codo-cerca" fill="none" stroke={PIEL} strokeWidth="12.500" />
        <path data-p="manga-cerca-2" fill="none" stroke="#0b1838" strokeOpacity=".3" strokeWidth="25" />
        <path data-p="manga-cerca" fill="none" stroke={tela} strokeWidth="21" /><path data-p="puno-cerca" fill="none" stroke={borde} strokeWidth="21" strokeLinecap="butt" />
        <g data-p="mano-cerca"><path d="M-7-4Q-6-9 0-9 8-9 8-3V4Q7 9 0 9-7 8-7 3Z" fill={PIEL} /><path d="M7-4H1M8 0H1M7 4H1" stroke={PIEL_SOMBRA} strokeWidth="1.500" /></g>
        {(tipo === "trompeta" || tipo === "bombo") && <g data-p="soplido" stroke="#ffe08a" strokeWidth="4.5"><path d="M0-15 14-23M4 0H22M0 15 14 23" /></g>}
      </g>
      {tipo === "trompeta" && [0, 1, 2].map((n) => <g key={n} data-p={`nota-${n}`} fill={n === 1 ? "#fff" : ORO}><ellipse rx="6.500" ry="5" transform="rotate(-20)" /><path d="M4.500-2V-24L15-19V-12L7-15.500V-2Z" /></g>)}
    </g>
  </svg>;
}
const TORSO = "M-10-76C-22-75-28-66-28-54L-22 7Q0 14 25 7L29-52C29-66 25-74 18-76Q4-66-10-76Z";

/** Lo que se ve del pelo por detrás de la cara. */
function Nuca({ tipo }: { tipo: Tipo }) {
  if (tipo === "bandera") return <><g data-p="cola"><path d="M0 0C-16-8-30 2-32 20-33 32-28 42-20 46-20 34-14 22 2 14Z" fill="#7a4524" /><path d="M-4 2C-18 2-25 12-26 26" fill="none" stroke="#96592f" strokeWidth="3" /></g>
    <path d="M-19-112q-5 24 6 32l12-3 2-34Z" fill="#7a4524" /></>;
  if (tipo === "paraguas") return <g fill="#1f1a24"><circle cx="-14" cy="-112" r="13" /><circle cx="-17" cy="-98" r="10.5" /><circle cx="-12" cy="-86" r="8" /></g>;
  return <path d="M-21-104q-6 22 5 27l8-2 2-24Z" fill={tipo === "bombo" ? "#2a2220" : PELO} />;
}
function Boca() {
  return <g data-p="boca"><path d="M-7-4Q3 0 9-5 10 6 2 8-6 7-7-4Z" fill="#7c2323" /><path d="M-6.5-3.600Q3 0 8.700-4.600L8.300-1.500Q2 2-5.800-.5Z" fill="#fff" /></g>;
}
function Gorro({ tipo }: { tipo: Tipo }) {
  if (tipo === "paraguas") return <><g fill="#1f1a24"><circle cx="-8" cy="-124" r="13" /><circle cx="7" cy="-130" r="14" /><circle cx="21" cy="-124" r="11" /><path d="M-17-112Q6-128 30-116L28-111Q6-119-13-107Z" /></g>
    <path d="M-18-118Q6-132 31-120v8Q6-123-18-109Z" fill={AZUL} /><path d="M-18-114.500Q6-128 31-116.500" fill="none" stroke={ORO} strokeWidth="2.600" /></>;
  if (tipo === "bombo") return <><path d="M-13-92Q-8-88-5-98L-7-112H-16ZM-7-94Q-6-74 8-73 22-74 26-88 18-84 12-86 2-88-3-100Z" fill="#2a2220" />
    <path d="M-18-111C-18-134-7-141 7-141S28-133 29-112Q6-119-18-111Z" fill={ORO} /><path d="M-18-111C-18-134-7-141 0-141-9-131-8-122-7-114Z" fill={ORO_SOMBRA} /><path d="M27-117Q42-118 46-110 38-107 28-110Z" fill={AZUL} /><path d="M-18-112Q6-120 29-113" fill="none" stroke={AZUL} strokeWidth="4" /></>;
  if (tipo === "bandera") return <><path d="M-19-108C-20-132-8-140 7-140 23-140 31-129 30-112 25-122 16-127 8-126-2-125-10-118-11-104Z" fill="#7a4524" /><path d="M-12-128Q2-137 18-133" fill="none" stroke="#96592f" strokeWidth="3" />
    <path d="M-16-118Q2-134 28-124" fill="none" stroke={ORO} strokeWidth="5" /></>;
  return <g transform="translate(0 -8)"><path d="M-17-112C-17-135-7-143 7-143S28-135 29-113Z" fill={AZUL} /><path d="M-17-112C-17-135-7-143 0-143-8-134-7-122-6-112Z" fill={AZUL_SOMBRA} />
          <path d="M-17.5-120Q6-114 29-120.500v8Q6-104-18-112Z" fill={ORO} />
          <path d="M-19-114Q6-106 31-114 39-108 38-104 6-98-27-103-27-108-19-114Z" fill={AZUL} /><path d="M-27-103Q6-98 38-104" fill="none" stroke={AZUL_SOMBRA} strokeWidth="2.4" /></g>;
}

/** El bombo va colgado adelante, con el parche hacia nosotros. El platillo de arriba lo golpea mientras suena la canción y después lo levanta. */
function Bombo() {
  return <g data-p="bombo">
    <path d="M-4-41H12V41H-4Z" fill="none" /><ellipse cx="11" cy="-4" rx="40" ry="42" fill={AZUL_SOMBRA} /><ellipse cx="7" cy="-2.500" rx="41" ry="42" fill={AZUL} />
    <circle r="42" fill={ORO} /><circle r="36.500" fill="#f8f0de" /><circle data-p="parche" r="36.500" fill="#e8d8b4" />
    <image href={`${import.meta.env.BASE_URL}escudo.png`} x="-25" y="-20" width="50" height="40.500" />
    {[20, 80, 140, 200, 260, 320].map((g) => <path key={g} d="M0-39V-44" stroke="#fff3c4" strokeWidth="6" transform={`rotate(${g})`} />)}
    <path d="M0-42V-52" stroke="#c9ced8" strokeWidth="5" /><ellipse cy="-53" rx="23" ry="4.500" fill={ORO} stroke={ORO_SOMBRA} strokeWidth="1.500" /><path d="M-12-54.500H8" stroke="#fff3c4" strokeWidth="1.800" />
    <g data-p="platillo"><ellipse rx="23" ry="4.500" fill="#ffd968" stroke={ORO_SOMBRA} strokeWidth="1.500" /><path d="M-6-3Q0-9 6-3Z" fill={ORO_SOMBRA} /></g>
  </g>;
}

const GAJOS = 10, RADIO = 64;
function Paraguas() {
  return <><path d="M0-6V122" stroke="#5b3a24" strokeWidth="5" /><path d="M0 122q0 10-9 9" fill="none" stroke="#5b3a24" strokeWidth="5" />
    <ellipse cy="2" rx={RADIO - 2} ry="9" fill="#16336f" />
    {Array.from({ length: GAJOS }, (_, i) => <path key={i} data-p={`gajo-${i}`} fill={i % 2 ? ORO : AZUL} />)}
    <path d={`M-${RADIO} 0C-${RADIO - 4}-30-30-50 0-50-22-40-36-22-40 6-50 7-60 4-${RADIO} 0Z`} fill="#0b1838" opacity=".16" /><path d="M0-50V-58" stroke="#5b3a24" strokeWidth="5" /></>;
}

const PANOS = 11, LARGO = 118, ANCHO = 74;
function Pano() {
  return <><path d="M0 92V-158" stroke="#c9a36a" strokeWidth="5.500" /><circle cy="-160" r="5" fill={ORO} />
    <path data-p="tela-0" fill={AZUL} /><path data-p="tela-1" fill={ORO} /><path data-p="tela-2" fill={AZUL} />
    {Array.from({ length: PANOS }, (_, i) => <path key={i} data-p={`pliegue-${i}`} />)}</>;
}

function Zapatilla({ sombra }: { sombra?: boolean }) {
  return <><path d="M-9-10H6C9-3 19-3 22 3 23 7 21 8 18 8H-8C-11 8-11-4-9-10Z" fill={sombra ? "#cfd6e6" : "#fff"} /><path d="M-10 8H21" stroke={ORO} strokeWidth="4" /><path d="M5-6 10-3" stroke="#5f83c0" strokeWidth="2.4" /></>;
}

export type Partes = Record<string, SVGElement>;
export const partes = (svg: SVGSVGElement): Partes => Object.fromEntries([...svg.querySelectorAll<SVGElement>("[data-p]")].map((e) => [e.dataset.p, e]));

export interface Pose {
  /** Segundos desde que apareció. */
  t: number;
  /** Vueltas del ciclo de caminar: 1 son dos pasos. */
  ciclo: number;
  /** De 0 (parado) a 1 (caminando). */
  andar: number;
  /** De 0 a 1: tira el cuerpo hacia atrás y levanta más los brazos. */
  festejo: number;
  /** De 0 a 1: rodillas flexionadas, para tomar impulso o caer. */
  agache: number;
  /** De 0 (tocando) a 1 (terminó la canción): los de los instrumentos los levantan y alientan. */
  alienta: number;
  /** De 0 a 1: en el aire, con las rodillas recogidas. */
  aire: number;
}
/** Golpes de la canción por segundo: van unos 102 por minuto. */
export const GOLPES = 1.7;
/** Pasos por segundo: un paseo tranquilo, más lento que la canción. */
export const PASOS = 1.45;
/** Lo que avanza en cada ciclo; con otro número los pies patinarían. */
export const ZANCADA = 88;

const mezcla = (a: number, b: number, p: number) => a + (b - a) * p;
const suave = (p: number) => p * p * (3 - 2 * p);
const n = (x: number) => x.toFixed(1);

/** Dónde queda la rodilla o el codo entre dos puntas. "lado" elige hacia dónde se dobla. */
function articular(ax: number, ay: number, bx: number, by: number, l1: number, l2: number, lado: 1 | -1) {
  const dx = bx - ax, dy = by - ay, d = Math.min(Math.max(Math.hypot(dx, dy), 1), l1 + l2 - 0.1);
  const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))) * lado + Math.atan2(dy, dx);
  return [ax + Math.cos(a) * l1, ay + Math.sin(a) * l1];
}

const APOYO = 0.58;
function pie(fase: number) {
  const f = ((fase % 1) + 1) % 1, medio = (ZANCADA * APOYO) / 2;
  if (f < APOYO) {
    const p = f / APOYO;
    return { x: mezcla(medio, -medio, p), y: 0, giro: p < 0.18 ? mezcla(-20, 0, p / 0.18) : p > 0.68 ? mezcla(0, 32, (p - 0.68) / 0.32) : 0 };
  }
  const p = (f - APOYO) / (1 - APOYO);
  return { x: mezcla(-medio, medio, suave(p)), y: -Math.sin(Math.PI * p) * 17, giro: mezcla(32, -20, suave(Math.min(1, p * 1.15))) };
}

const ATRAS: Record<Tipo, number> = { paraguas: 5, bombo: 7, trompeta: 13, bandera: 6 };
export function posar(tipo: Tipo, p: Partes, { t, ciclo, andar, festejo, agache, aire, alienta }: Pose) {
  const compas = Math.sin(t * Math.PI * GOLPES);
  const canta = 0.55 + 0.45 * Math.sin(t * Math.PI * GOLPES * 2 + 1);
  const caderaY = -92 + andar * 3.2 * Math.cos(4 * Math.PI * (ciclo - 0.04)) + festejo * (2 + 3 * Math.abs(compas)) + agache * 26;
  for (const [lado, desfase, quieto] of [["cerca", 0, -13], ["lejos", 0.5, 13]] as const) {
    const a = pie(ciclo + desfase);
    let x = mezcla(quieto, a.x, andar), y = a.y * andar, giro = a.giro * andar;
    if (lado === "lejos") { const golpe = festejo * Math.max(0, compas); giro -= golpe * 20; }
    x = mezcla(x, lado === "cerca" ? -4 : 20, aire); y = mezcla(y, lado === "cerca" ? -34 : -46, aire); giro = mezcla(giro, 24, aire);
    // El talón o la punta tocan el piso, no el centro del pie.
    const r = (giro * Math.PI) / 180, alza = giro > 0 ? Math.sin(r) * 16 : Math.sin(-r) * 8;
    const tx = x - 2, ty = y - 10 - alza, cx = lado === "cerca" ? -5 : 6;
    const [kx, ky] = articular(cx, caderaY, tx, ty - 5, 43, 43, -1);
    p[`pierna-${lado}`].setAttribute("d", `M${n(cx)} ${n(caderaY)}Q${n(mezcla(cx, kx, 0.86))} ${n(mezcla(caderaY, ky, 0.86))} ${n(kx)} ${n(ky)}T${n(tx)} ${n(ty - 5)}`.replace(/T.*/, `L${n(tx)} ${n(ty - 5)}`));
    p[`pie-${lado}`].setAttribute("transform", `translate(${n(tx)} ${n(ty)}) rotate(${n(giro)})`);
  }

  const inclina = 4 * andar - ATRAS[tipo] * festejo + 16 * agache * (1 - aire) + 6 * aire + 1.6 * andar * Math.sin(4 * Math.PI * ciclo);
  p.cuerpo.setAttribute("transform", `translate(0 ${n(caderaY)}) rotate(${n(inclina)})`);
  p["brazo-lejos"].setAttribute("transform", `translate(0 ${n(caderaY)}) rotate(${n(inclina)})`);
  const cabeza = -5 * festejo + 3 * andar * Math.sin(4 * Math.PI * ciclo + 1);
  p.cabeza.setAttribute("transform", `rotate(${n(cabeza)} 5 -78)`);

  const alMundo = (x: number, y: number) => { const r = (inclina * Math.PI) / 180; return [x * Math.cos(r) - y * Math.sin(r), caderaY + x * Math.sin(r) + y * Math.cos(r)]; };
  const brazo = (lado: string, sx: number, sy: number, [hx, hy]: number[], l: number, dobla: 1 | -1 = 1) => {
    const [cx, cy] = articular(sx, sy, hx, hy, l, l, dobla), mxm = mezcla(sx, cx, 0.66), mym = mezcla(sy, cy, 0.66);
    p[`codo-${lado}`].setAttribute("d", `M${n(sx)} ${n(sy)}L${n(cx)} ${n(cy)}L${n(hx)} ${n(hy)}`);
    for (const m of [`manga-${lado}`, `manga-${lado}-2`]) p[m]?.setAttribute("d", `M${n(sx)} ${n(sy)}L${n(mxm)} ${n(mym)}`);
    const largo = Math.hypot(cx - sx, cy - sy) || 1, ux = (cx - sx) / largo, uy = (cy - sy) / largo;
    p[`puno-${lado}`]?.setAttribute("d", `M${n(mxm + ux * 7)} ${n(mym + uy * 7)}L${n(mxm + ux * 11.500)} ${n(mym + uy * 11.500)}`);
  };
  const mano = (cual: string, [x, y]: number[], giro = 0, s = 1) => p[cual].setAttribute("transform", `translate(${n(x)} ${n(y)}) rotate(${n(giro)}) scale(${s})`);
  /** Sube y baja lo que lleva para alentar: de -1 (abajo) a 1 (arriba). */
  const aliento = compas;
  const cerrados = festejo > 0.4 && (t * 0.5) % 1 < 0.7 || t % 3.1 < 0.13;
  p["ojos-abiertos"].style.opacity = cerrados ? "0" : "1"; p["ojos-cerrados"].style.opacity = cerrados ? "1" : "0";
  if (tipo === "trompeta") p.boca.style.opacity = String(suave(alienta)); // antes la tapa la trompeta
  p.boca.setAttribute("transform", `translate(16 -87) scale(1 ${n(0.45 + 0.75 * canta)})`);

  if (tipo === "paraguas") {
    // El brazo lo sube y lo baja, sin apuro, mientras gira: cada gajo se corre alrededor del palo.
    const px = 33, sube = 1 - 15 * aliento, cerca = [px, -60 + sube], ladeo = 5 * Math.sin(t * Math.PI * GOLPES) * (0.4 + 0.6 * festejo);
    const [wx, wy] = alMundo(px, -60 + sube);
    p.paraguas.setAttribute("transform", `translate(${n(wx)} ${n(wy)}) rotate(${n(ladeo)}) translate(0 -96)`);
    const giro = t * 1.5 + festejo * 0.2;
    for (let i = 0; i < GAJOS; i++) {
      const paso = (Math.PI * 2) / GAJOS, a0 = ((((giro + i * paso) % (Math.PI * 2)) + Math.PI * 2.5) % (Math.PI * 2)) - Math.PI / 2, a1 = a0 + paso, tope = Math.PI / 2;
      // Solo se ve la mitad de adelante; los gajos de los bordes se cortan ahí.
      const v = a0 < tope ? [a0, Math.min(a1, tope)] : a1 > Math.PI * 1.5 ? [-tope, a1 - Math.PI * 2] : null, e = p[`gajo-${i}`];
      if (!v || v[1] - v[0] < 0.01) { e.setAttribute("d", ""); continue; }
      const [s0, s1] = v.map(Math.sin), [c0, c1] = v.map(Math.cos), x0 = RADIO * s0, x1 = RADIO * s1, y0 = 9 * c0, y1 = 9 * c1;
      e.setAttribute("d", `M0-50C${n(x0 * 0.5)}-50 ${n(x0 * 0.95)}-30 ${n(x0)} ${n(y0)}Q${n((x0 + x1) / 2)} ${n((y0 + y1) / 2 - 7)} ${n(x1)} ${n(y1)}C${n(x1 * 0.95)}-30 ${n(x1 * 0.5)}-50 0-50Z`);
    }
    // El otro brazo acompaña el canto, bien arriba cuando festeja.
    const puno = [mezcla(42 + 6 * compas, 60, festejo), mezcla(-40 - 8 * Math.abs(compas), -98 - 14 * Math.abs(compas), festejo)];
    brazo("cerca", -13, -60, cerca, 34); brazo("lejos", 18, -60, puno, 32); mano("mano-cerca", cerca, -80); mano("puno-lejos-solo", puno);
    return;
  }

  if (tipo === "bombo") {
    // Mientras suena, un golpe al parche y otro al platillo, alternados. Después levanta el platillo y lo sube y lo baja.
    const fase = (t * GOLPES) % 1, plato = (t * GOLPES + 0.5) % 1, toca = 1 - alienta, golpe = Math.exp(-fase * 5) * toca, abre = Math.sin(Math.PI * plato) ** 0.8;
    const bx = 47, by = -5, gb = -inclina * 0.7, rb = (-gb * Math.PI) / 180;
    p.bombo.setAttribute("transform", `translate(${n(bx + golpe)} ${by}) rotate(${n(gb)})`);
    p.parche.style.opacity = String(golpe * 0.8);
    const lejos = [mezcla(51 + abre * 9, mezcla(53, 50, festejo) - 2 * aliento, alienta), mezcla(-69 - abre * 23 * (0.65 + 0.35 * festejo), -107 - (14 + 2 * festejo) * aliento, alienta)];
    // El platillo está dibujado dentro del bombo, que va inclinado: al levantarlo hay que descontarlo.
    const dx = lejos[0] - bx, dy = lejos[1] - 5 - by;
    p.platillo.setAttribute("transform", `translate(${n(mezcla(abre * 9, dx * Math.cos(rb) - dy * Math.sin(rb), alienta))} ${n(mezcla(-58 - abre * 23 * (0.65 + 0.35 * festejo), dx * Math.sin(rb) + dy * Math.cos(rb), alienta))}) rotate(${n(mezcla(abre * 12, -12 - 12 * aliento - gb, alienta))})`);
    // La maza sube despacio y cae rápido. El brazo se mueve por los ángulos del hombro y del codo, que siempre dobla hacia adelante.
    const pega = (fase < 0.62 ? suave(fase / 0.62) : 1 - ((fase - 0.62) / 0.38) ** 2) * (0.8 + 0.2 * festejo), alza = mezcla(pega, 0.72 - 0.28 * aliento, alienta);
    const hombro = (mezcla(93, 112, alza) * Math.PI) / 180, codo = (mezcla(16, -30, alza) * Math.PI) / 180;
    const cerca = [-13 + 31 * (Math.cos(hombro) + Math.cos(codo)), -60 + 31 * (Math.sin(hombro) + Math.sin(codo))];
    brazo("cerca", -13, -60, cerca, 31); brazo("lejos", 18, -60, lejos, mezcla(30, 37, alienta)); mano("mano-cerca", cerca, mezcla(-10, -45, alza)); mano("puno-lejos-solo", lejos);
    p.maza.setAttribute("transform", `translate(${n(cerca[0])} ${n(cerca[1])}) rotate(${n(mezcla(12, -44, alza))})`);
    mano("soplido", [bx + 38, by - 56], -30, 0.8); p.soplido.style.opacity = String(aire > 0.1 ? 0 : Math.max(0, 1 - plato * 4) * toca);
    return;
  }

  if (tipo === "bandera") {
    // El mástil va de lado a lado y la tela llega un poco después, ondulando.
    const ida = t * Math.PI * 0.95, vaiven = Math.sin(ida), palo = mezcla(1 + 21 * vaiven, 4 + 29 * vaiven, festejo), px = 37 + 6 * vaiven, py = -48 - 5 * Math.abs(compas);
    const [wx, wy] = alMundo(px, py), rp = (palo * Math.PI) / 180;
    p.bandera.setAttribute("transform", `translate(${n(wx)} ${n(wy)}) rotate(${n(palo)})`);
    const arrastre = Math.cos(ida) * mezcla(17, 24, festejo);
    const punto = (u: number, v: number) => {
      const onda = Math.sin(t * 7.5 - u * 6.2 + v * 0.7) * 14 * u ** 0.7;
      return [-u * LARGO * (0.94 + 0.05 * Math.sin(t * 5 + v)), -154 + v * ANCHO * (1 - 0.06 * u) + onda + arrastre * u * u + 10 * u * u - palo * u * 0.5];
    };
    const linea = (v: number, u0 = 0, u1 = 1, m = PANOS) => Array.from({ length: m + 1 }, (_, i) => punto(mezcla(u0, u1, i / m), v).map(n).join(" "));
    const cinta = (v0: number, v1: number, u0?: number, u1?: number, m?: number) => `M${linea(v0, u0, u1, m).join("L")}L${linea(v1, u0, u1, m).reverse().join("L")}Z`;
    p["tela-0"].setAttribute("d", cinta(0, 1)); p["tela-1"].setAttribute("d", cinta(0.32, 0.68)); p["tela-2"].setAttribute("d", "");
    for (let i = 0; i < PANOS; i++) {
      const u = (i + 0.5) / PANOS, pend = Math.cos(t * 7.5 - u * 6.2 + 0.35) * Math.min(1, u * 2.5), e = p[`pliegue-${i}`];
      e.setAttribute("d", cinta(0, 1, i / PANOS, (i + 1.04) / PANOS, 1)); e.setAttribute("fill", pend > 0 ? "#fff" : "#0b1838"); e.setAttribute("opacity", (Math.abs(pend) * (pend > 0 ? 0.13 : 0.24)).toFixed(2));
    }
    // Las dos manos agarran el mástil y lo siguen.
    const enPalo = (d: number) => { const r = rp - (inclina * Math.PI) / 180; return [px + d * Math.sin(r), py - d * Math.cos(r)]; };
    const cerca = enPalo(-20), lejos = enPalo(9);
    brazo("cerca", -13, -60, cerca, 32); brazo("lejos", 18, -60, lejos, 27); mano("mano-cerca", cerca, -80); mano("puno-lejos-solo", lejos);
    p.cola.setAttribute("transform", `translate(-15 -118) rotate(${n(10 * Math.sin(4 * Math.PI * ciclo + 2) * andar + 9 * compas * festejo + 25 * aire)})`);
    return;
  }

  // Mientras suena, la trompeta sale de la boca. Después la levanta y la sube y la baja, cantando.
  const rc = (cabeza * Math.PI) / 180, bx = 29 - 5, by = -86 + 78;
  const soplando = -10 - 12 * festejo + 5 * andar * Math.sin(4 * Math.PI * ciclo) + festejo * 7 * compas, arriba = -58 - 12 * aliento, ra = (arriba * Math.PI) / 180;
  const punta = mezcla(soplando, arriba, alienta), rt = (punta * Math.PI) / 180;
  const mx = mezcla(5 + bx * Math.cos(rc) - by * Math.sin(rc), 57 - 3 * aliento - 20 * Math.cos(ra) + 8 * Math.sin(ra), alienta);
  const my = mezcla(-78 + bx * Math.sin(rc) + by * Math.cos(rc), -98 - (19 + 2 * festejo) * aliento - 20 * Math.sin(ra) - 8 * Math.cos(ra), alienta);
  p.trompeta.setAttribute("transform", `translate(${n(mx)} ${n(my)}) rotate(${n(punta)})`);
  const sobre = (x: number, y: number) => [mx + x * Math.cos(rt) - y * Math.sin(rt), my + x * Math.sin(rt) + y * Math.cos(rt)];
  // Una mano la suelta y acompaña con el puño; la otra se corre para sostenerla sola.
  const agarre = sobre(27, 8), cerca = [mezcla(agarre[0], 27 + 3 * aliento, alienta), mezcla(agarre[1], -40 + 9 * aliento, alienta)], lejos = sobre(mezcla(52, 20, alienta), 8.5);
  brazo("cerca", -13, -60, cerca, mezcla(38, 32, alienta)); brazo("lejos", 18, -60, lejos, mezcla(32, 37, alienta)); mano("mano-cerca", cerca, mezcla(punta, -20, alienta)); mano("dedos-lejos", lejos, punta, 0.75);

  // Sopla en frases cortas, con una pausa para tomar aire.
  const sopla = aire > 0.1 || (t % 2.4) >= 1.9 ? 0 : 1 - alienta, golpe = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 3.4);
  p.cachete.setAttribute("r", n(5 + sopla * (1.5 + 1.8 * golpe)));
  const [sx, sy] = sobre(104, 0);
  p.soplido.setAttribute("transform", `translate(${n(sx)} ${n(sy)}) rotate(${n(punta)}) scale(${n(0.7 + 0.5 * golpe)})`);
  p.soplido.style.opacity = String(sopla * (0.35 + 0.65 * golpe));
  for (let i = 0; i < 3; i++) {
    const v = ((t * 0.75 + i / 3) % 1), rb = (inclina * Math.PI) / 180;
    const ox = sx * Math.cos(rb) - sy * Math.sin(rb), oy = caderaY + sx * Math.sin(rb) + sy * Math.cos(rb);
    p[`nota-${i}`].setAttribute("transform", `translate(${n(ox - v * 40 + 8 * Math.sin(v * 7 + i))} ${n(oy - 12 - v * 46)}) rotate(${n(14 * Math.sin(v * 6 + i))}) scale(${n(0.5 + 0.6 * Math.min(1, v * 3))})`);
    p[`nota-${i}`].style.opacity = String(aire > 0.1 ? 0 : Math.min(1, v * 6) * (1 - v) * 1.4 * (1 - alienta));
  }
}
