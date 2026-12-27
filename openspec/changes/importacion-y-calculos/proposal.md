# Proposal

## Why

TolochaTracks-web ya tiene cuentas, pero todavía no puede guardar ninguna ruta. Este cambio permite subir las rutas que exporta la app, y los GPX de otros programas, y obtener las mismas cifras que en el móvil.

Es el tercer cambio de `docs/hoja-de-ruta.md`. `cuentas-y-acceso`, del que depende para saber de quién es cada ruta, está archivado.

## What Changes

- Importación de archivos JSON de TolochaTracks y GPX mediante la API pública, un archivo por petición.
- Conservación de todos los puntos legibles y del archivo original comprimido.
- Detección de rutas repetidas, con opción de reemplazarlas.
- Cálculo de todas las cifras de resumen y de detalle de la app: totales, parciales, distancia por minuto y series de las gráficas.
- Pruebas que comparan esas cifras con las del código Dart, a partir de rutas ficticias.
- Página web «Importar» para subir hasta 100 archivos y ver el resultado de cada uno.

## Decisiones acordadas

Tomadas con la persona responsable el 27/12/2026. Las demás decisiones de producto siguen en la propuesta archivada de `base-proyecto-y-ci`.

| Tema | Decisión |
|---|---|
| Interfaz | Se incluye una página de subida sencilla. El historial y el detalle esperan al cambio 4. |
| Límite | **100 archivos por subida**, en lugar de los 50 de la hoja de ruta. Siguen siendo 25 MB por archivo. |
| Cálculos | Resumen y detalle completos. La pausa automática de la app no se porta: solo sirve al grabar. |
| JSON después de GPX | El JSON reemplaza solo a la ruta importada desde GPX y se avisa. El resultado no depende del orden de subida. |
| GPX después de JSON | El GPX se omite y no se ofrece reemplazar, porque el JSON tiene más datos. |
| Misma ruta | Entre dos JSON, por su identificador. Con un GPX, si el primer y el último punto coinciden con ±1 segundo y ±10 metros. |
| Mínimo | Una ruta necesita al menos 2 puntos con hora y coordenadas válidas. Si los filtros dejan la distancia en 0, se importa igualmente. |

## Supuestos por revisar

No se hablaron de forma expresa. Aprobar esta propuesta los confirma:

- Cada track de un GPX se acepta o se rechaza por separado.
- Al reemplazar una ruta se guarda el original nuevo y se borra el anterior.
- Se rechazan las rutas de más de 90 días, para que un archivo con fechas erróneas no bloquee el servidor.
- La velocidad que traen algunos GPX no se usa: se calcula a partir de los puntos. El dato sigue en el archivo original.
- El nombre del track se guarda como nombre de la ruta, salvo en los GPX de la app, donde es automático.
- El nombre del archivo no se envía ni se guarda.

## Capabilities

### New Capabilities

- `importacion-rutas`: lectura de JSON y GPX, validación, rutas repetidas, conservación de los datos y privacidad de lo importado.
- `calculos-ruta`: cifras de resumen y de detalle de una ruta, equivalentes a las de la app.

### Modified Capabilities

- `aplicacion-web`: se añade la página de importación y su enlace en la navegación.

## Fuera de alcance

- Lista de rutas, calendario, mapa, gráficas y pantalla de detalle (cambio 4). La API ya devolverá los datos que necesitan.
- Editar la actividad, el nombre, las notas o las etiquetas; descargar rutas u originales; borrar rutas y papelera (cambio 4).
- Estadísticas globales y récords (cambio 5).
- Pausa automática y demás lógica de grabación.
- Sincronización con la app, tokens de acceso y formatos FIT, TCX y KML.
- Archivos comprimidos (`.gpx.gz`, `.zip`) y arrastrar archivos a la página.

## Impact

- **API:** dos operaciones nuevas, `POST /api/v1/importaciones` y `GET /api/v1/rutas/:id/estadisticas`. No cambia ninguna existente.
- **Datos:** tres tablas nuevas, `archivos`, `archivos_partes` y `rutas`. Las migraciones no tocan los datos existentes; revertirlas borra las rutas importadas.
- **Código:** `apps/api`, `apps/web`, `e2e` y `scripts`.
- **Documentación:** `docs/instalacion.md` (tamaño máximo en el proxy y vuelta atrás), `docs/desarrollo.md` (cifras de referencia) y `docs/hoja-de-ruta.md`.
- **Dependencia nueva, pendiente de aprobación:** `saxes` 6, lector de XML con licencia ISC, que trae `xmlchars`. Recibir archivos no necesita ninguna. **Aprobar esta propuesta incluye aprobarla.**
