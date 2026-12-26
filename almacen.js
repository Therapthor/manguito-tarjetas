// Los diseños subidos se guardan en este navegador (IndexedDB).
const abrir = () => new Promise((ok, mal) => {
  const r = indexedDB.open('tarjetas', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('disenos', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => mal(r.error);
});

async function usar(modo, accion) {
  const db = await abrir();
  try {
    return await new Promise((ok, mal) => {
      const t = db.transaction('disenos', modo);
      const r = accion(t.objectStore('disenos'));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => mal(t.error);
    });
  } finally { db.close(); }
}

export const leerDisenos = () => usar('readonly', s => s.getAll());
export const guardarDiseno = d => usar('readwrite', s => s.put(d));
export const borrarDiseno = id => usar('readwrite', s => s.delete(id));

export function leer(clave, defecto) {
  try { return JSON.parse(localStorage.getItem(clave)) ?? defecto; } catch { return defecto; }
}
export function guardar(clave, valor) {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin almacenamiento */ }
}
