# Proposal

## Why

Las rutas importadas se pueden consultar y descargar, pero no corregir, organizar ni borrar. Este cambio permite ponerles nombre, notas y etiquetas, corregir su actividad, encontrarlas por texto o etiqueta y eliminarlas con margen para arrepentirse.

Es el quinto cambio de `docs/hoja-de-ruta.md`. `historial-y-detalle`, del que depende, está archivado.

## What Changes

- Edición de actividad, nombre, notas y etiquetas desde el detalle. Cambiar la actividad recalcula las cifras.
- Etiquetas propias de cada cuenta, con una página para renombrarlas, unirlas o eliminarlas.
- Búsqueda por texto y filtro por etiquetas en la lista, el calendario y los totales.
- Selección de varias rutas en la lista para etiquetarlas o enviarlas a la papelera.
- Papelera de 30 días con restauración, borrado definitivo y vaciado.
- Importar una ruta que está en la papelera ofrece restaurarla.
- Al reemplazar una ruta se conserva la actividad corregida a mano. Hoy se perdería.
- El GPX y el JSON descargados incluyen nombre, notas y etiquetas, y la importación los recupera del JSON.

## Decisiones acordadas

Tomadas con la persona responsable el 27/12/2026.

| Tema | Decisión |
|---|---|
| Varias rutas a la vez | Solo para etiquetar y para enviar a la papelera. Nombre, notas y actividad se editan de una en una |
| Qué se puede seleccionar | Las rutas cargadas en la lista, 100 como máximo. No «todas las que cumplen el filtro». No hay selección en el calendario |
| Lotes | Se aplican enteros o no se aplican. Permiten añadir y quitar etiquetas sin tocar las demás |
| Confirmación al borrar | Una sola ruta va a la papelera sin preguntar y ofrece «Deshacer». Varias piden confirmación |
| Actividad corregida | Se conserva al reemplazar, también en el reemplazo automático de un GPX por su JSON, y las cifras se calculan con ella. Si nunca se corrigió, se usa la del archivo |
| Importar una ruta de la papelera | No cambia nada hasta pulsar «Restaurar». Vuelve con sus datos y, si el archivo es un JSON y la ruta venía de un GPX, se actualiza con él |
| Borrado definitivo | La persona cuando quiera, de una en una o vaciando la papelera, siempre con confirmación. El sistema, a los 30 días |
| Purga | Al arrancar y después periódicamente. La ruta deja de estar accesible justo a los 30 días, aunque no se haya purgado |
| Volver a borrar | Una ruta restaurada que se borra de nuevo empieza otros 30 días |
| Rutas en la papelera | No cuentan en listas, totales ni calendario. No se abren, editan ni descargan: responden como una inexistente |
| Etiquetas | Se crean al usarlas, con sugerencias, y se gestionan en una página. Hasta 40 caracteres y 20 por ruta. Sin colores ni jerarquía |
| Etiquetas iguales | No distinguen mayúsculas, pero sí acentos: «Monte» y «monte» son la misma; «Aragon» y «Aragón», no. Se muestra como se escribió la primera vez |
| Renombrar con un nombre ocupado | Se avisa y, si se confirma, se unen |
| Búsqueda | En nombre y notas, sin distinguir mayúsculas ni acentos. Deben aparecer todas las palabras, en cualquier orden |
| Varias etiquetas | La ruta debe tenerlas todas |
| Descargas | GPX y JSON incluyen nombre, notas y etiquetas, con un aviso en la web. La importación los lee del JSON; del GPX, solo nombre y actividad, como ahora |
| Textos | Nombre de hasta 200 caracteres y notas de hasta 5.000, sin formato. Un nombre vacío vuelve a mostrar la actividad |
| Dos pestañas a la vez | Solo se envían los campos cambiados. Si coinciden, gana el último guardado |
| Permisos | Todo es exclusivo de la cuenta propietaria. El administrador no ve rutas, papelera ni etiquetas ajenas. La papelera de una cuenta desactivada también se purga |
| Vuelta atrás | Revertir las migraciones pierde notas y etiquetas, y las rutas de la papelera vuelven a verse. Se documenta |

## Supuestos por revisar

Han surgido al escribir la propuesta. Aprobarla los confirma:

- **Actividad ya corregida:** para volver a la del archivo se elige a mano, y sigue contando como corregida.
- **Al reemplazar o actualizar:** nombre, notas y etiquetas del archivo solo rellenan lo que la ruta tenga vacío, como ya ocurre con el nombre.
- **Etiquetas sin rutas:** se conservan, con 0 rutas, hasta que la persona las elimine.
- **Etiquetas y papelera:** renombrar, unir o eliminar una etiqueta afecta también a las rutas de la papelera, pero el número de rutas que se muestra no las cuenta.
- **Comas:** una etiqueta no puede llevarlas, porque separan las palabras clave del GPX.
- **Datos del JSON que no cumplen los límites:** se recortan o se omiten sin rechazar la ruta.
- **Páginas nuevas:** «Papelera» y «Etiquetas» se abren desde el historial, no desde la navegación principal, para no recargarla en el móvil.

## Capabilities

### New Capabilities

- `edicion-rutas`: cambio de nombre, notas y actividad de una ruta propia.
- `etiquetas-rutas`: etiquetas de cada cuenta, su asignación a una o varias rutas y su gestión.
- `papelera-rutas`: borrado recuperable, restauración, borrado definitivo y caducidad.

### Modified Capabilities

- `historial-rutas`: etiquetas en el listado, búsqueda por texto, filtro por etiquetas y selección de varias rutas.
- `importacion-rutas`: resultado para las rutas de la papelera, restauración con el archivo, actividad corregida y datos personales del JSON.
- `descarga-rutas`: nombre, notas y etiquetas en GPX y JSON, con su aviso.
- `aplicacion-web`: resultado «En la papelera» y su restauración en la página de importación.

## Fuera de alcance

- Editar el nombre, las notas o la actividad de varias rutas a la vez.
- Seleccionar todas las rutas que cumplen un filtro sin cargarlas.
- Editar los puntos, recortar, dividir o unir rutas.
- Volver a la actividad del archivo con un botón, historial de cambios y deshacer ediciones.
- Avisar de un cambio hecho a la vez en otra pestaña.
- Colores, jerarquía o etiquetas compartidas, y notas con formato.
- Cambiar los 30 días desde la configuración.
- Leer notas o etiquetas de un GPX.
- Reparto y estadísticas por etiqueta (`panel-estadisticas`).
- Sincronizar estos datos con la app Android.

## Impact

- **API:** diez operaciones nuevas (`PATCH /rutas/:id`, `POST /rutas/etiquetas`, `POST /rutas/papelera`, `GET /etiquetas`, `PATCH` y `DELETE /etiquetas/:id`, `GET /papelera`, `POST /papelera/restaurar`, `DELETE /papelera/:id` y `DELETE /papelera`). `GET /rutas`, `/rutas/calendario`, `/rutas/:id/estadisticas` y `POST /importaciones` ganan parámetros o campos.
- **Datos:** cinco migraciones, de `0007` a `0011`. Solo añaden: tres columnas en `rutas` y las tablas `etiquetas` y `rutas_etiquetas`. **Aprobar esta propuesta incluye aprobar que revertirlas borra notas y etiquetas.**
- **Servidor:** primera tarea periódica de la aplicación, la purga de la papelera.
- **Código:** `apps/api`, `apps/web`, `e2e` y `scripts/smoke.ts`.
- **Documentación:** `README.md`, `docs/instalacion.md`, `docs/desarrollo.md` y `docs/hoja-de-ruta.md`.
- **Dependencias nuevas:** ninguna.
