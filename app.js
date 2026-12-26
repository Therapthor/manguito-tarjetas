import { dibujar, aJPEG, cargarFuente } from './tarjeta.js?v=20261226c';
import { leerDisenos, guardarDiseno, borrarDiseno, leer, guardar } from './almacen.js?v=20261226c';
import { crearZip } from './zip.js?v=20261226c';

const $ = id => document.getElementById(id);
const PAUSA = 900;       // ms entre descargas, para que el navegador no las bloquee
const LADO_MAX = 2000;   // px; mantiene livianos los diseños subidos
const EJEMPLO = 'Nombre Apellido';
const ESTADOS = { pendiente: 'En espera', generando: 'Generando…', preparada: 'Preparada', lista: 'Descargada', error: 'Falló' };
const ICONOS = {
  bajar: 'M12 4v11m-5-5 5 5 5-5M5 20h14',
  quitar: 'M6 6l12 12M18 6 6 18',
  subir: 'M12 19V6m-6 6 6-6 6 6',
};

let disenos = [];        // { id, imagen, url, blob?, nombre: {x,y,ancho,alto,tamano,color,alineacion,tapar} }
let activo = null;
let editando = false;
let enMarcha = false, detener = false, empaquetando = false;
let mostrado = '';       // nombre visible en la vista previa cuando el campo está vacío
let cola = leer('cola', []).map(t => ['generando', 'preparada'].includes(t.estado) ? { ...t, estado: 'pendiente' } : t);

const esperar = ms => new Promise(r => setTimeout(r, ms));
const limpiarTexto = t => t.normalize('NFC').replace(/\s+/g, ' ').trim();
const nombresEscritos = () => $('entrada').value.split(/\r?\n/).map(limpiarTexto).filter(Boolean);
const pendientes = () => cola.filter(t => t.estado === 'pendiente');

function icono(d) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', d); s.append(p);
  return s;
}
function boton(clase, texto, alPulsar) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = clase; b.textContent = texto; b.onclick = alPulsar;
  return b;
}
function botonIcono(nombre, etiqueta, alPulsar) {
  const b = boton('icono', '', alPulsar);
  b.title = etiqueta; b.setAttribute('aria-label', etiqueta); b.append(icono(ICONOS[nombre]));
  return b;
}
let relojAviso;
function avisar(texto) {
  $('aviso').textContent = texto; $('aviso').hidden = false;
  clearTimeout(relojAviso); relojAviso = setTimeout(() => { $('aviso').hidden = true; }, 6000);
}

/* ---------- Vista previa ---------- */
let turno = 0;
async function previsualizar(texto = filaActual() || nombresEscritos()[0] || mostrado || EJEMPLO) {
  if (!activo) return;
  const mio = ++turno;
  await cargarFuente(texto);
  if (mio === turno) dibujar($('previa'), activo, texto);
}

/* ---------- Cola ---------- */
function pintarCola() {
  guardar('cola', cola);
  $('lista').replaceChildren(...cola.map(t => {
    const li = document.createElement('li');
    li.className = t.estado;
    const nombre = boton('nombre', t.nombre, () => { mostrado = t.nombre; previsualizar(t.nombre); });
    nombre.title = `Ver ${t.nombre}`;
    const estado = document.createElement('span');
    estado.className = 'estado'; estado.textContent = t.estado === 'lista' && t.zip ? 'En el ZIP' : ESTADOS[t.estado];
    li.append(nombre, estado);
    if (t.estado === 'lista' || t.estado === 'error')
      li.append(botonIcono('bajar', `Descargar de nuevo: ${t.nombre}`, () => repetir(t)));
    if (!['generando', 'preparada'].includes(t.estado))
      li.append(botonIcono('quitar', `Quitar ${t.nombre}`, () => { cola = cola.filter(x => x !== t); pintarCola(); }));
    return li;
  }));
  const listas = cola.filter(t => t.estado === 'lista' || t.estado === 'preparada').length;
  $('vacia').hidden = cola.length > 0;
  $('limpiar').hidden = !listas || enMarcha;
  $('resumen').textContent = cola.length ? `${listas} de ${cola.length}` : '';
  $('barra').hidden = !enMarcha;
  $('barra').firstElementChild.style.transform = `scaleX(${cola.length ? listas / cola.length : 0})`;
  pintarBoton();
}

function pintarBoton() {
  const n = nombresEscritos().length, faltan = pendientes().length;
  $('generar').disabled = !activo || editando || empaquetando || !n;
  $('generar').textContent = n === 0 ? 'Descargar tarjetas' : n === 1 ? 'Descargar 1 tarjeta' : `Descargar ${n} tarjetas`;
  const m = n + faltan || cola.length;
  $('empaquetar').disabled = !activo || editando || enMarcha || !m;
  $('empaquetar').textContent = empaquetando ? 'Empaquetando…' : m ? `Empaquetar ${m} en un ZIP` : 'Empaquetar en ZIP';
  $('marcha').hidden = !enMarcha && !faltan;
  $('marcha').disabled = !activo || editando || detener;
  $('marcha').textContent = !enMarcha ? `Continuar (${faltan})` : detener ? 'Deteniendo…' : 'Detener';
}

function filasACola() {
  cola.push(...nombresEscritos().map(nombre => ({ nombre, estado: 'pendiente' })));
  $('entrada').value = '';
  alEscribir();
}

// Pasa todas las filas a la cola y arranca; si ya está corriendo, se suman al final.
function enviar() {
  if (!nombresEscritos().length || !activo || editando || empaquetando) return;
  filasACola();
  iniciar();
}

// El archivo se llama igual que el cliente; solo se quitan los signos que Windows o el móvil no admiten.
const archivoDe = nombre => (nombre.replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ')
  .replace(/^[. ]+|[. ]+$/g, '').slice(0, 100).trim() || 'Tarjeta') + '.jpg';

async function crearTarjeta(nombre) {
  await cargarFuente(nombre);
  const canvas = document.createElement('canvas');
  dibujar(canvas, activo, nombre);
  return aJPEG(canvas);
}

function descargar(blob, archivo) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = archivo;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function procesar(t) {
  t.estado = 'generando';
  pintarCola();
  mostrado = t.nombre;
  if (!$('entrada').value) previsualizar(t.nombre);
  try { descargar(await crearTarjeta(t.nombre), archivoDe(t.nombre)); t.estado = 'lista'; t.zip = false; }
  catch (e) { console.error(e); t.estado = 'error'; }
}

async function iniciar() {
  detener = false;
  pintarCola();
  if (enMarcha) return;
  enMarcha = true;
  let siguiente;
  while (!detener && (siguiente = pendientes()[0])) {
    await procesar(siguiente);
    pintarCola();
    if (pendientes().length) await esperar(PAUSA);
  }
  enMarcha = detener = false;
  pintarCola();
  avisarFallos(cola);
}

function avisarFallos(tareas) {
  const fallos = tareas.filter(t => t.estado === 'error').length;
  if (fallos) avisar(`${fallos === 1 ? 'Una tarjeta falló' : fallos + ' tarjetas fallaron'}. Usa el botón de descarga de su fila para repetir.`);
}

// Junta en un ZIP las filas escritas y lo pendiente; si no hay nada nuevo, toda la cola.
async function empaquetar() {
  if (enMarcha || editando || !activo) return;
  filasACola();
  const tareas = pendientes().length ? pendientes() : [...cola];
  if (!tareas.length) return;
  const antes = new Map(tareas.map(t => [t, t.estado]));
  enMarcha = empaquetando = true; detener = false;
  for (const t of tareas) t.estado = 'pendiente';
  const archivos = [];
  for (const t of tareas) {
    if (detener) break;
    if (!cola.includes(t)) continue; // la quitaron mientras esperaba
    t.estado = 'generando';
    pintarCola();
    try {
      archivos.push({ nombre: archivoDe(t.nombre), blob: await crearTarjeta(t.nombre) });
      t.estado = 'preparada';
    } catch (e) { console.error(e); t.estado = 'error'; }
  }
  try {
    if (!detener && archivos.length) {
      const zip = await crearZip(archivos);
      if (!detener) {
        const d = new Date(), dos = n => String(n).padStart(2, '0');
        descargar(zip, `Tarjetas Manguitope ${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}.zip`);
        for (const t of tareas) if (t.estado === 'preparada') { t.estado = 'lista'; t.zip = true; }
      }
    }
  } catch (e) { console.error(e); avisar('No se pudo crear el ZIP. Prueba con menos tarjetas a la vez.'); }
  // Si se detuvo o falló, cada tarjeta vuelve a como estaba.
  for (const t of tareas) if (['preparada', 'pendiente'].includes(t.estado)) t.estado = antes.get(t);
  enMarcha = empaquetando = detener = false;
  pintarCola();
  avisarFallos(tareas);
}

// Si la cola está corriendo, la tarjeta vuelve a la fila; si no, se descarga ya.
async function repetir(t) {
  if (editando) return avisar('Guarda primero el diseño.');
  if (empaquetando) return avisar('Espera a que termine el ZIP.');
  if (enMarcha) { t.estado = 'pendiente'; return pintarCola(); }
  await procesar(t);
  pintarCola();
}

function filaActual() {
  const e = $('entrada');
  return limpiarTexto(e.value.split('\n')[e.value.slice(0, e.selectionStart).split('\n').length - 1]);
}

let filas = 1;
function alEscribir() {
  const e = $('entrada');
  const n = e.value.split('\n').length;
  if (n !== filas) {
    filas = n;
    $('numeros').textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
  }
  $('numeros').scrollTop = e.scrollTop;
  guardar('borrador', e.value);
  previsualizar(); pintarBoton();
}

$('entrada').value = leer('borrador', '');
$('entrada').addEventListener('input', alEscribir);
$('entrada').addEventListener('scroll', () => { $('numeros').scrollTop = $('entrada').scrollTop; });
for (const ev of ['keyup', 'click']) $('entrada').addEventListener(ev, () => previsualizar());
$('entrada').addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); enviar(); }
});
$('formulario').addEventListener('submit', e => { e.preventDefault(); enviar(); });
$('empaquetar').onclick = empaquetar;
$('marcha').onclick = () => {
  if (enMarcha) { detener = true; pintarBoton(); } else iniciar();
};
$('limpiar').onclick = () => { cola = cola.filter(t => t.estado !== 'lista'); pintarCola(); };

/* ---------- Diseños ---------- */
function pintarGaleria() {
  const piezas = disenos.map((d, i) => {
    const div = document.createElement('div');
    div.className = 'diseno';
    const b = boton('miniatura', '', () => elegir(d));
    b.setAttribute('aria-pressed', d === activo);
    b.setAttribute('aria-label', d.blob ? `Usar diseño ${i + 1}` : 'Usar diseño original');
    b.disabled = editando;
    const img = document.createElement('img');
    img.src = d.url; img.alt = '';
    b.append(img); div.append(b);
    if (d.blob && d === activo && !editando) div.append(boton('enlace', 'Ajustar', () => editar(true)));
    return div;
  });
  if (!editando) {
    const subir = boton('subir', '', () => {
      if (enMarcha) return avisar('Espera a que termine la cola para cambiar el diseño.');
      $('archivo').click();
    });
    subir.append(icono(ICONOS.subir), 'Subir diseño');
    piezas.push(subir);
  }
  $('galeria').replaceChildren(...piezas);
}

function elegir(d) {
  if (enMarcha) return avisar('Espera a que termine la cola para cambiar el diseño.');
  activo = d;
  guardar('disenoActivo', d.id);
  pintarGaleria(); pintarBoton(); previsualizar();
}

async function reducir(blob) {
  const img = await createImageBitmap(blob);
  const f = Math.min(1, LADO_MAX / Math.max(img.width, img.height));
  if (f === 1) return { imagen: img, blob };
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const chico = await aJPEG(c, 0.95);
  return { imagen: await createImageBitmap(chico), blob: chico };
}

// El diseño nuevo hereda la zona del nombre del diseño original, a escala.
$('archivo').onchange = async e => {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  try {
    const { imagen, blob } = await reducir(archivo);
    const base = disenos[0];
    const fx = imagen.width / base.imagen.width, fy = imagen.height / base.imagen.height;
    const z = base.nombre;
    const nuevo = {
      id: `d${Date.now()}`, imagen, blob, url: URL.createObjectURL(blob),
      nombre: { ...z, x: z.x * fx, y: z.y * fy, ancho: z.ancho * fx, alto: z.alto * fy, tamano: z.tamano * Math.min(fx, fy) },
    };
    disenos.push(nuevo);
    elegir(nuevo);
    editar(true);
    await persistir(nuevo);
  } catch (err) {
    console.error(err);
    avisar('No se pudo abrir esa imagen. Usa un archivo JPG, PNG o WebP.');
  }
};

async function persistir(d) {
  try { await guardarDiseno({ id: d.id, blob: d.blob, nombre: d.nombre }); }
  catch (err) { console.error(err); avisar('Este navegador no permitió guardar el diseño. Funcionará hasta que cierres la página.'); }
}

/* ---------- Ajuste de la zona del nombre ---------- */
function editar(si) {
  if (si && enMarcha) return avisar('Espera a que termine la cola para ajustar el diseño.');
  editando = si;
  $('ajustes').hidden = $('caja').hidden = !si;
  if (si) {
    const z = activo.nombre;
    $('a-tamano').value = z.tamano / activo.imagen.height * 100;
    $('a-color').value = z.color;
    $('a-alineacion').value = z.alineacion;
    $('a-tapar').checked = z.tapar;
    pintarCaja();
  }
  pintarGaleria(); pintarBoton(); previsualizar();
}

function pintarCaja() {
  const { imagen: { width: W, height: H }, nombre: z } = activo;
  Object.assign($('caja').style, {
    left: z.x / W * 100 + '%', top: z.y / H * 100 + '%',
    width: z.ancho / W * 100 + '%', height: z.alto / H * 100 + '%',
  });
}

function mover(inicio, dx, dy, redimensionar) {
  const { imagen: { width: W, height: H }, nombre: z } = activo;
  const entre = (v, a, b) => Math.min(Math.max(v, a), b);
  if (redimensionar) {
    z.ancho = entre(inicio.ancho + dx, W * 0.05, W - z.x);
    z.alto = entre(inicio.alto + dy, H * 0.03, H - z.y);
  } else {
    z.x = entre(inicio.x + dx, 0, W - z.ancho);
    z.y = entre(inicio.y + dy, 0, H - z.alto);
  }
  pintarCaja(); previsualizar();
}

$('caja').addEventListener('pointerdown', e => {
  e.preventDefault();
  $('caja').focus();
  const redimensionar = e.target === $('esquina');
  const inicio = { ...activo.nombre };
  const escala = activo.imagen.width / $('previa').clientWidth;
  $('caja').setPointerCapture(e.pointerId);
  $('caja').onpointermove = m => mover(inicio, (m.clientX - e.clientX) * escala, (m.clientY - e.clientY) * escala, redimensionar);
  $('caja').onpointerup = $('caja').onpointercancel = () => { $('caja').onpointermove = null; };
});
$('caja').addEventListener('keydown', e => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault();
  const paso = activo.imagen.width / 400;
  mover({ ...activo.nombre }, d[0] * paso, d[1] * paso, e.shiftKey);
});
$('a-tamano').oninput = e => { activo.nombre.tamano = e.target.value / 100 * activo.imagen.height; previsualizar(); };
$('a-color').oninput = e => { activo.nombre.color = e.target.value; previsualizar(); };
$('a-alineacion').onchange = e => { activo.nombre.alineacion = e.target.value; previsualizar(); };
$('a-tapar').onchange = e => { activo.nombre.tapar = e.target.checked; previsualizar(); };
$('a-listo').onclick = async () => { await persistir(activo); editar(false); };
$('a-eliminar').onclick = async () => {
  if (!confirm('¿Eliminar este diseño?')) return;
  const d = activo;
  disenos = disenos.filter(x => x !== d);
  editar(false);
  elegir(disenos[0]);
  await borrarDiseno(d.id).catch(console.error);
};

/* ---------- Inicio ---------- */
async function pedir(ruta) {
  const r = await fetch(ruta, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${ruta}: ${r.status}`);
  return r;
}
async function arrancar() {
  alEscribir();
  pintarCola();
  const config = await (await pedir('diseno/config.json')).json();
  const blob = await (await pedir('diseno/' + config.imagen)).blob();
  disenos = [{ id: 'base', imagen: await createImageBitmap(blob), url: URL.createObjectURL(blob), nombre: config.nombre }];
  for (const d of await leerDisenos().catch(() => [])) {
    try { disenos.push({ ...d, imagen: await createImageBitmap(d.blob), url: URL.createObjectURL(d.blob) }); }
    catch (err) { console.error(err); }
  }
  elegir(disenos.find(d => d.id === leer('disenoActivo')) || disenos[0]);
}
arrancar().catch(err => {
  console.error(err);
  avisar('No se pudo cargar el diseño. Revisa tu conexión y recarga la página.');
});
