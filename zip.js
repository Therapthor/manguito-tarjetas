// Crea un ZIP sin recomprimir: los JPEG ya están comprimidos.
const TABLA = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (const b of bytes) c = TABLA[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// campos: [bytes, valor] en little-endian
function cabecera(campos) {
  const v = new DataView(new ArrayBuffer(campos.reduce((s, [n]) => s + n, 0)));
  let i = 0;
  for (const [n, valor] of campos) { n === 4 ? v.setUint32(i, valor, true) : v.setUint16(i, valor, true); i += n; }
  return v.buffer;
}

// "Ana.jpg", "Ana (2).jpg"… Windows no distingue mayúsculas.
function sinRepetir(nombre, usados) {
  const [, base, ext] = nombre.match(/^(.*?)(\.[^.]*)?$/);
  let final = nombre;
  for (let n = 2; usados.has(final.toLowerCase()); n++) final = `${base} (${n})${ext || ''}`;
  usados.add(final.toLowerCase());
  return final;
}

export async function crearZip(archivos) { // [{ nombre, blob }]
  const d = new Date();
  const hora = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1;
  const fecha = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
  const partes = [], indice = [], usados = new Set();
  let posicion = 0, largoIndice = 0;
  for (const { nombre, blob } of archivos) {
    const n = new TextEncoder().encode(sinRepetir(nombre, usados));
    const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    // versión 2.0, nombres en UTF-8 (0x0800), sin compresión
    const comun = [[2, 20], [2, 0x0800], [2, 0], [2, hora], [2, fecha], [4, crc], [4, blob.size], [4, blob.size], [2, n.length], [2, 0]];
    partes.push(cabecera([[4, 0x04034B50], ...comun]), n, blob);
    indice.push(cabecera([[4, 0x02014B50], [2, 20], ...comun, [2, 0], [2, 0], [2, 0], [4, 0], [4, posicion]]), n);
    posicion += 30 + n.length + blob.size;
    largoIndice += 46 + n.length;
  }
  const total = archivos.length;
  const fin = cabecera([[4, 0x06054B50], [2, 0], [2, 0], [2, total], [2, total], [4, largoIndice], [4, posicion], [2, 0]]);
  return new Blob([...partes, ...indice, fin], { type: 'application/zip' });
}
