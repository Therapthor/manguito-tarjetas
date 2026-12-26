# Tarjetas Manguitope

Panel para generar tarjetas de miembro honorario con el nombre de cada cliente. Funciona por completo en el navegador: los nombres no se envían a ningún servidor.

## Uso

1. Escribe un nombre por fila, o pega una lista.
2. Pulsa **Descargar tarjetas** (o Ctrl + Enter). Se crean y descargan solas, una tras otra, en JPEG. Puedes enviar más filas mientras la cola corre.
   Para recibirlas juntas, usa **Empaquetar en ZIP**: un solo archivo con todas las imágenes.
3. La primera vez, el navegador puede pedir permiso para descargar varios archivos: acéptalo.

## Cambiar el diseño

**Desde el panel:** *Subir diseño*, coloca el recuadro donde va el nombre y guarda. Queda guardado solo en ese navegador.

**Para todos los dispositivos:** reemplaza `diseno/tarjeta.webp` (sin nombre impreso) y ajusta `diseno/config.json`:

| Campo | Significado |
|---|---|
| `imagen` | Archivo dentro de `diseno/` |
| `x`, `y`, `ancho`, `alto` | Zona del nombre, en píxeles de la imagen |
| `tamano` | Tamaño máximo de letra; los nombres largos se reducen solos |
| `color`, `alineacion` | Color y `left`, `center` o `right` |
| `tapar` | `true` si la imagen ya trae un nombre impreso en esa zona |

## Publicar

En GitHub: **Settings → Pages → Deploy from a branch → main → / (root)**.

Fuente: Libre Franklin (SIL Open Font License).

## Al modificar el código

Cambia el valor `?v=` en `index.html` y en las primeras líneas de `app.js`. Así el navegador carga la versión nueva y no la que tenía guardada.
