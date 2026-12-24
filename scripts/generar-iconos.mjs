// Recorta el escudo (marca/logo-original.png) de su fondo liso y genera
// public/escudo.png y los íconos de la PWA.
import sharp from "sharp";

// Se trabaja a cuatro veces el tamaño para que el contorno quede parejo.
const N = 4;
const origen = sharp("marca/logo-original.png").removeAlpha();
const { width: w0, height: h0 } = await origen.metadata();
const { data, info } = await origen.resize(w0 * N, h0 * N, { kernel: "cubic" }).raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info, total = w * h;
const fondo = [...data.subarray(0, 3)];
const distancia = (i) => Math.hypot(data[i * 3] - fondo[0], data[i * 3 + 1] - fondo[1], data[i * 3 + 2] - fondo[2]);
const vecinos = (i) => { const x = i % w; return [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < total - w ? i + w : i]; };

// Inundación desde un borde: así no se borran el amarillo del escudo ni las estrellas.
const afuera = new Uint8Array(total).fill(0);
let frente = [0];
afuera[0] = 1;
while (frente.length) {
  const i = frente.pop();
  for (const j of vecinos(i)) if (!afuera[j] && distancia(j) < 100) { afuera[j] = 1; frente.push(j); }
}

// Las piezas sueltas: la más alta es el escudo y la otra, la cinta. Lo chico es ruido.
const pieza = new Int32Array(total), piezas = [];
for (let i = 0; i < total; i++) {
  if (afuera[i] || pieza[i]) continue;
  const n = piezas.length + 1, p = { n, alto: (i / w) | 0, tam: 0 };
  pieza[i] = n; frente = [i];
  while (frente.length) {
    const k = frente.pop(); p.tam++;
    for (const j of vecinos(k)) if (!afuera[j] && !pieza[j]) { pieza[j] = n; frente.push(j); }
  }
  piezas.push(p);
}
const [escudoPieza, cinta] = piezas.sort((a, b) => b.tam - a.tam).slice(0, 2).sort((a, b) => a.alto - b.alto);

// El contorno venía mezclado con el fondo naranja: se repinta con el color de cada
// pieza, y también hacia afuera para que el suavizado no traiga ningún halo.
const pintar = (i, color) => { for (let c = 0; c < 3; c++) data[i * 3 + c] = color[c]; };
const BORDE = { [escudoPieza.n]: { color: [52, 44, 34], ancho: 5 }, [cinta.n]: { color: [0, 51, 153], ancho: 9 } };
const alfa = Buffer.alloc(total);
const nivel = new Uint8Array(total);
let capa = [];
for (let i = 0; i < total; i++) {
  if (BORDE[pieza[i]]) { alfa[i] = 255; if (vecinos(i).some((j) => afuera[j])) { nivel[i] = 1; capa.push(i); } }
}
const orilla = capa;
for (let d = 1; capa.length; d++) {
  const sigue = [];
  for (const i of capa) {
    const b = BORDE[pieza[i]];
    if (d > b.ancho) continue;
    pintar(i, b.color);
    for (const j of vecinos(i)) if (alfa[j] && !nivel[j]) { nivel[j] = 1; sigue.push(j); }
  }
  capa = sigue;
}
capa = orilla;
for (let d = 0; d < 12; d++) {
  const sigue = [];
  for (const i of capa) for (const j of vecinos(i)) if (!alfa[j] && !nivel[j]) { nivel[j] = 1; pintar(j, data.subarray(i * 3, i * 3 + 3)); sigue.push(j); }
  capa = sigue;
}
const suave = await sharp(alfa, { raw: { width: w, height: h, channels: 1 } }).blur(2.2).toColourspace("b-w").raw().toBuffer();
const conAlfa = Buffer.alloc(total * 4);
for (let i = 0; i < total; i++) {
  data.copy(conAlfa, i * 4, i * 3, i * 3 + 3);
  // Sin restos fuera de las dos piezas.
  conAlfa[i * 4 + 3] = Math.max(0, Math.min(255, (suave[i] - 64) * 2));
}
const escudo = await sharp(conAlfa, { raw: { width: w, height: h, channels: 4 } }).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).png().toBuffer();
await sharp(escudo).resize({ width: 840, kernel: "lanczos3" }).png({ palette: true, quality: 95, effort: 10 }).toFile("public/escudo.png");

const ORO = "#fdb746";
const icono = async (lado, ocupa, archivo) => {
  const dentro = Math.round(lado * ocupa);
  const dibujo = await sharp(escudo).resize(dentro, dentro, { fit: "inside", kernel: "lanczos3" }).png().toBuffer();
  await sharp({ create: { width: lado, height: lado, channels: 4, background: ORO } })
    .composite([{ input: dibujo, gravity: "center" }]).png().toFile(`public/${archivo}`);
};
await Promise.all([
  icono(64, 0.96, "favicon.png"), icono(192, 0.88, "icono-192.png"), icono(512, 0.88, "icono-512.png"),
  icono(180, 0.86, "icono-apple.png"), icono(512, 0.7, "icono-adaptable-512.png"),
]);
