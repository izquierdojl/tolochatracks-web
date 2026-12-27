# Proposal

## Why

Las rutas ya se pueden importar, pero no consultar: la web solo muestra el resultado de la subida. Este cambio permite encontrarlas, verlas con todo lo que enseña la app y descargarlas.

Es el cuarto cambio de `docs/hoja-de-ruta.md`. `importacion-y-calculos`, del que depende, está archivado.

## What Changes

- Historial en lista, con filtros por actividad y fechas, totales y miniatura de cada recorrido.
- Calendario mensual, con las rutas del día elegido debajo.
- Detalle de cada ruta con mapa, cifras, gráficas y parciales. Al recorrer una gráfica se señala ese punto en el mapa.
- Mapas de OpenStreetMap, OpenTopoMap y CyclOSM, o ninguno.
- Descarga en GPX, en JSON y del archivo original.
- Límite de parciales y de barras por minuto, que resuelve la mejora técnica 7 de la hoja de ruta.
- Al entrar se llega al historial y no a la portada.

El cambio 4 de la hoja de ruta **se divide en dos**. Editar, etiquetar y borrar pasa a un cambio nuevo, `edicion-y-papelera`.

## Decisiones acordadas

Tomadas con la persona responsable el 27/12/2026.

| Tema | Decisión |
|---|---|
| Alcance | Dos cambios: este, de consulta, y después `edicion-y-papelera` |
| Filtros | Actividad y fechas (desde y hasta), con accesos a «Este mes» y «Este año» |
| Calendario | Mensual. La vista anual queda para `panel-estadisticas` |
| Mapa inicial | OpenStreetMap activado, con aviso y selector |
| Descargas | El GPX y el JSON llevan todos los puntos guardados, sin filtrar |
| Parciales | Como máximo 5.000. Por encima se omiten y se propone un paso mayor |
| Miniaturas | Se calculan al importar y se guardan, con una migración |
| Detalle | Lo que muestra la app, más las gráficas enlazadas con el mapa |
| Al entrar | Se va al historial |

## Supuestos por revisar

Se propusieron sin respuesta expresa o han surgido al escribir la propuesta. Aprobarla los confirma:

- **Totales:** suman todas las rutas filtradas, no solo las visibles, y añaden el desnivel positivo a los tres de la app.
- **Día de una ruta:** aquel en que empezó, en la zona horaria de la cuenta.
- **Filtros:** una actividad cada vez, como en la app. Se guardan en la dirección de la página.
- **Lista:** de la más reciente a la más antigua, de 25 en 25 y agrupada por meses.
- **Calendario:** aplica el filtro de actividad, pero no el de fechas. Se abre en el mes de la ruta más reciente.
- **«Sin mapas»:** el trazado se dibuja igualmente, sobre un fondo liso.
- **Preferencias:** el mapa y el paso de los parciales se recuerdan en el navegador, como el tema.
- **Qué recibe el proveedor del mapa:** la IP, la zona que se ve y **la dirección de la instalación** (por ejemplo, `https://rutas.example.org`). OpenStreetMap exige esto último. No recibe la ruta concreta, el trazado ni la cuenta.
- **Volver a importar una descarga:** da las mismas cifras si se usa el formato del que procede la ruta. Un GPX no lleva precisión ni velocidad, así que el de una ruta importada desde JSON puede variar.
- **JSON de una ruta importada desde GPX:** al subirlo de nuevo sustituye a esa ruta, por la regla vigente de prioridad del JSON.
- **Original en GPX:** se descarga completo. La web avisa de que incluye las demás rutas que tuviera el archivo.

## Capabilities

### New Capabilities

- `historial-rutas`: listado, filtros, totales, calendario y miniaturas de las rutas propias.
- `detalle-ruta`: consulta de una ruta con su mapa, cifras, gráficas y parciales.
- `descarga-rutas`: obtención de una ruta en GPX, en JSON o en su archivo original.

### Modified Capabilities

- `calculos-ruta`: límite de parciales y de distancia por minuto, y posición de cada muestra de las series.
- `api-publica`: las descargas no responden en JSON de la API.
- `aplicacion-web`: destino al entrar, enlace «Rutas», acceso al detalle desde la importación y teselas como única petición a terceros.

## Fuera de alcance

- Editar la actividad, el nombre, las notas o las etiquetas; borrar rutas y papelera (`edicion-y-papelera`).
- Buscar por texto y filtrar por etiqueta (`edicion-y-papelera`).
- Vista anual, evolución y récords (`panel-estadisticas`).
- Resaltar en el mapa el tramo de un parcial.
- Descargar varias rutas a la vez.
- Mapa con todas las rutas, compartir e intermediar las teselas desde el servidor.

## Impact

- **API:** seis operaciones nuevas, todas de lectura: `GET /rutas`, `/rutas/calendario`, `/rutas/:id/trazado`, `/rutas/:id/gpx`, `/rutas/:id/json` y `/rutas/:id/original`. `GET /rutas/:id/estadisticas` añade campos y omite los parciales por encima del límite.
- **Datos:** una migración añade a `rutas` la columna `miniatura`. No es destructiva. Ninguna versión publicada tiene rutas; en desarrollo, las ya importadas mostrarán el icono de su actividad hasta que se reemplacen.
- **Código:** `apps/api`, `apps/web`, `e2e` y `scripts/smoke.ts`.
- **Documentación:** `README.md`, `docs/instalacion.md` y `docs/hoja-de-ruta.md`.
- **Dependencias nuevas, pendientes de aprobación:** `leaflet` 1.9 (BSD-2-Clause, sin dependencias) y `recharts` 3 (MIT, con unas diez dependencias, entre ellas Redux Toolkit), ya previstas en `AGENTS.md`. Además, `react-is`, que Recharts exige, y `@types/leaflet`, solo para desarrollo. **Aprobar esta propuesta incluye aprobarlas.**
