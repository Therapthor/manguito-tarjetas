// Dibuja una tarjeta: imagen de fondo + nombre ajustado a su zona.
const FUENTE = '"Libre Franklin", system-ui, sans-serif';
const LINEA = 1.12;
const REF = 200; // tamaño de referencia para medir

const fuente = px => `740 ${px}px ${FUENTE}`;

export const cargarFuente = texto => document.fonts.load(fuente(40), texto || 'A').catch(() => {});

// Una línea; si obliga a achicar demasiado, prueba con dos.
function componer(ctx, texto, z) {
  ctx.font = fuente(REF);
  const ancho = t => ctx.measureText(t).width / REF; // ancho por px de fuente
  const una = { lineas: [texto], px: Math.min(z.tamano, z.ancho / ancho(texto), z.alto / LINEA) };
  const palabras = texto.split(' ');
  if (una.px >= z.tamano * 0.62 || palabras.length < 2) return una;
  let mejor = una, menor = Infinity;
  for (let i = 1; i < palabras.length; i++) {
    const lineas = [palabras.slice(0, i).join(' '), palabras.slice(i).join(' ')];
    const mayor = Math.max(...lineas.map(ancho));
    const px = Math.min(z.tamano, z.ancho / mayor, z.alto / (2 * LINEA));
    if (px > una.px && mayor < menor) { mejor = { lineas, px }; menor = mayor; }
  }
  return mejor;
}

// Color predominante en el borde de la zona, para tapar el texto original.
function colorDeFondo(ctx, x, y, w, h) {
  const { data } = ctx.getImageData(x, y, w, h);
  const canales = [[], [], []];
  const tomar = (px, py) => { const i = (py * w + px) * 4; canales.forEach((c, k) => c.push(data[i + k])); };
  for (let px = 0; px < w; px++) { tomar(px, 0); tomar(px, h - 1); }
  for (let py = 0; py < h; py++) { tomar(0, py); tomar(w - 1, py); }
  return `rgb(${canales.map(c => c.sort((a, b) => a - b)[c.length >> 1]).join()})`;
}

export function dibujar(canvas, diseno, texto) {
  const { imagen, nombre: z } = diseno;
  const W = imagen.width, H = imagen.height;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(imagen, 0, 0);

  if (z.tapar) {
    const x = Math.max(0, Math.round(z.x)), y = Math.max(0, Math.round(z.y));
    const w = Math.min(W - x, Math.round(z.ancho)), h = Math.min(H - y, Math.round(z.alto));
    ctx.fillStyle = colorDeFondo(ctx, x, y, w, h);
    ctx.fillRect(x, y, w, h);
  }
  if (!texto) return;

  const { lineas, px } = componer(ctx, texto, z);
  ctx.font = fuente(px);
  ctx.fillStyle = z.color;
  ctx.textAlign = z.alineacion;
  ctx.textBaseline = 'alphabetic';
  const x = z.x + { left: 0, center: z.ancho / 2, right: z.ancho }[z.alineacion];
  const mayuscula = px * 0.742; // altura de mayúscula de Libre Franklin
  const primera = z.y + z.alto / 2 + mayuscula / 2 - (lineas.length - 1) * px * LINEA / 2;
  lineas.forEach((l, i) => ctx.fillText(l, x, primera + i * px * LINEA));
}

export const aJPEG = (canvas, calidad = 0.85) => new Promise((ok, mal) =>
  canvas.toBlob(b => b ? ok(b) : mal(new Error('No se pudo crear el JPEG')), 'image/jpeg', calidad));
