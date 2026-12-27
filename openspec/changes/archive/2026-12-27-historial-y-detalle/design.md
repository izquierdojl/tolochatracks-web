# Design

## Context

El motivo, las decisiones de producto y los supuestos están en `proposal.md`. Condicionan el diseño:

- El resumen de cada ruta ya está en columnas de `rutas`; los puntos, en un documento comprimido (`trazado`) que hay que leer entero.
- `GET /rutas/:id/estadisticas` ya devuelve resumen, parciales y series, pero sin coordenadas ni límite de parciales.
- `validPoints` (`calculations/summary.ts`) da los puntos que cuentan, los mismos que la app dibuja.
- La actividad se guarda ya decidida. Este cambio no modifica ninguna ruta: solo la importación escribe.
- El importador toma `trk/name` como nombre propio, salvo si `creator` es `TolochaTracks`, y trunca `duracionSegundos` a segundos.

Comprobado el 27/12/2026:

- `Temporal` está disponible en Node 26.14 y en `node:26-alpine` (26.15.1), con zonas horarias. TypeScript 6 incluye sus tipos en `ESNext.Temporal`.
- En Recharts 3.11, las flechas del teclado mueven el punto activo **sin llamar a `onMouseMove`**. El punto activo se lee con `useActiveTooltipDataPoints`.
- La documentación de Leaflet pide no restringir `referrerPolicy` con OpenStreetMap. Con la política por defecto de los navegadores, el proveedor recibe el origen de la web, no la dirección de la página.

## Goals / Non-Goals

**Goals:**

- Que listar y sumar no abra ningún trazado.
- Que ninguna respuesta crezca sin límite, sea cual sea el archivo importado.
- Que la elección del mapa sea el único camino por el que la web contacta con terceros.

**Non-Goals:**

- Guardar en el servidor las preferencias de visualización.
- Unificar la descarga con la exportación de la app byte a byte: basta con que el formato sea compatible.

## Decisions

### 1. Organización

```text
apps/api/src/
  tracks/list.ts, calendar.ts   consultas de listado, totales y mes
  tracks/dates.ts               días de la cuenta <-> instantes
  tracks/thumbnail.ts, path.ts  miniatura y trazado simplificado (puro)
  exports/gpx.ts, json.ts, filename.ts   (puro)
  routes/tracks.ts, routes/downloads.ts
apps/web/src/
  tracks/     formatos, filtros de la dirección, preferencias y consultas
  components/tracks/   tarjeta, miniatura, calendario, mapa, gráficas y parciales
  pages/TracksPage.tsx, TrackPage.tsx
```

`apps/web/src/import/format.ts` pasa a `tracks/format.ts` y se completa con ritmo, velocidad, desnivel, altitud y etiqueta de tramo, según `formato.dart`. Los nombres de las actividades salen de `ImportPage.tsx` a un módulo común.

### 2. Operaciones

Todas con acceso `account`, y todas filtran por `cuenta_id`.

| Operación | Parámetros | Respuesta |
|---|---|---|
| `GET /rutas` | `actividad`, `desde`, `hasta` (`AAAA-MM-DD`), `cursor` | `{rutas, siguiente, totales}` |
| `GET /rutas/calendario` | `mes` (`AAAA-MM`), `actividad` | `{mes, dias: [{fecha, rutas, actividades, distanciaMetros}], totales}` |
| `GET /rutas/:id/trazado` | | `{tramos: [[[lat, lon], ...]], inicio, fin}` |
| `GET /rutas/:id/estadisticas` | los actuales | añade `parcialesOmitidos`, `pasoSugerido`, `porMinutoOmitido`, `ruta.origen` y `lat` y `lon` en las series |
| `GET /rutas/:id/gpx`, `/json`, `/original` | | el archivo |

- `inicio` y `fin` del trazado son el primer y el último punto que cuentan, o nulos: un tramo de un solo punto no se dibuja, pero el marcador sí.
- Las rutas de un día se piden con `GET /rutas?desde=X&hasta=X`. Así el calendario tiene como máximo 31 días y no necesita páginas.
- **Alternativa:** meter el trazado en `estadisticas`. Se descarta porque se volvería a enviar con cada cambio de parciales.

### 3. Páginas y totales

`siguiente` es una referencia opaca: el `inicio` en milisegundos y el `id` de la última ruta. Se ordena por `inicio` e `id` descendentes y se continúa a partir de esa pareja. **Alternativa:** número de página; se descarta porque importar entre dos peticiones repetiría rutas.

Los totales salen de un `SUM` con el mismo filtro y sin la referencia. No se añade un índice por `inicio`: el de `cuenta_id` ya limita la búsqueda a unos miles de filas.

### 4. Días en la zona de la cuenta

`dates.ts` convierte cada fecha en el intervalo `[inicio del día, inicio del siguiente)` con `Temporal.PlainDate.toZonedDateTime`, que resuelve los días de 23 y 25 horas y los que no tienen medianoche. MariaDB compara instantes UTC. El reparto por días del mes se hace en Node con la misma función.

**Alternativa:** `CONVERT_TZ` exige cargar las tablas de zonas en MariaDB, algo que la imagen no garantiza a quien use su propia base de datos.

En la web, los accesos «Este mes» y «Este año» y los días se calculan con `Intl`, porque no todos los navegadores tienen `Temporal`.

### 5. Miniatura

Migración `0006_anadir_miniatura`: `alter table rutas add miniatura text null`. `down` elimina la columna, que se puede volver a calcular desde el trazado.

- Se calcula en `prepare`, a partir de `validPoints`: 200 puntos repartidos más el último, como en la app.
- Se guarda como una lista JSON de enteros de 0 a 1000 (`[x0, y0, x1, y1, ...]`), unos 2 KB. A diferencia de la app, que estira cada eje por separado, conserva las proporciones y centra el recorrido.
- Entra en `columns()`, así que el reemplazo la actualiza sin más código.
- Nula si hay menos de 2 puntos o no hay desplazamiento. La web muestra entonces el icono.

### 6. Trazado simplificado

Por cada tramo se conservan el primero, el último y los que se alejan más de `d` metros del último conservado, con `d = 2`. Si el total supera 20.000 puntos se duplica `d` y se repite; desde la segunda vuelta se omiten los tramos que caben en `d`. Es lineal en cada vuelta y siempre termina, también si cada punto forma un tramo. Las coordenadas se envían con 6 decimales (unos 10 cm).

**Alternativa:** Douglas-Peucker conserva mejor las curvas, pero puede ser cuadrático con datos extraños.

### 7. Límite de parciales

`calculate` cuenta los parciales **antes** de generarlos, con la distancia o el tiempo total dividido entre el paso. Si pasan de 5.000 devuelve la lista vacía, `parcialesOmitidos: true` y, en `pasoSugerido`, el primer paso mayor del mismo modo que cabe, o nulo. `porMinuto` sigue la misma regla.

Los tests de referencia no cambian: ninguna ruta de referencia llega al límite.

Las series conservan el índice del punto de cada muestra, y la vista añade sus coordenadas. La muestra inicial de distancia, que la app añade en 0, usa el primer punto.

### 8. Descargas

| | GPX | JSON | Original |
|---|---|---|---|
| Tipo | `application/gpx+xml` | `application/json` | El de su `origen` |
| Extensión | `.gpx` | `.json` | La de su `origen` |

- **Cabeceras:** `Content-Disposition: attachment` y `X-Content-Type-Options: nosniff`.
- **GPX:** `creator="TolochaTracks-web"`. `trk/name` solo si la ruta tiene nombre; el automático va en `metadata/name`, que el importador no lee. Coordenadas, altitudes y horas llevan todos sus decimales, no los 7 y 1 de la app: redondear la altitud cambiaría el desnivel. Los números se escriben sin exponente, que XML no admite. Se eliminan los caracteres no válidos en XML 1.0.
- **JSON:** los campos de `Sesion.aJson`, con `formato: 3`. Como el original de la app, lleva los segundos activos enteros.
- **Identificador** sin `app_id`: `web-` y los 16 primeros caracteres del SHA-256 de las horas y coordenadas de los extremos. No depende de la instalación.
- **Nombre:** traducción de `nombreBaseSesion`, con la hora en la zona de la cuenta. El original añade `_original`, para no confundirlo con los generados.
- **Rutas grandes:** el texto se genera por bloques de 5.000 puntos, y entre bloques se cede el turno con `setImmediate`. Se escribe en la respuesta respetando `drain`, y se detiene si el cliente se va.
- La web descarga con `fetch` y crea un enlace temporal, para poder explicar los errores. `api()` gana una variante que devuelve el archivo y su nombre, con plazo de 5 minutos.

### 9. Mapa

Leaflet 1.9 directamente, en un componente propio que lo crea en un efecto. **Alternativa:** `react-leaflet` es otra dependencia para un solo mapa.

- Los proveedores, sus direcciones, niveles y atribuciones son los de `proveedor_mapas.dart`. La atribución está siempre visible y enlaza con la licencia.
- El recorrido se dibuja en SVG con clases, y sus colores son variables nuevas del tema: `--route`, `--route-start`, `--route-end` y `--route-edge`. Cambian con el tema sin volver a dibujar.
- El inicio y el fin llevan icono y texto, no solo color.
- Con «Sin mapas» no se crea ninguna capa de teselas: no hay nada que pueda pedir recursos.
- Un `tileerror` muestra el aviso; la siguiente tesela correcta lo retira.
- La rueda del ratón solo amplía después de pulsar el mapa, para no atrapar el desplazamiento de la página.
- Los textos de los controles se traducen.
- El aviso de privacidad es un texto fijo bajo el mapa, no una ventana.

La preferencia se guarda en `localStorage` (`tolochatracks.mapa`, `tolochatracks.parciales`) con el patrón de `theme.ts`. Un valor desconocido equivale al inicial.

### 10. Gráficas enlazadas

Recharts, con un componente interno que lee `useActiveTooltipDataPoints` y comunica la muestra activa a la página. Cubre ratón, tacto y teclado con un solo mecanismo. La página pasa al mapa solo la posición, y el mapa mueve un marcador ya creado: no se vuelve a dibujar nada más.

Los ejes convierten a kilómetros, minutos y km/h al mostrar.

### 11. Páginas de la web

| Dirección | Contenido |
|---|---|
| `/rutas` | Lista. `actividad`, `desde`, `hasta` |
| `/rutas?vista=calendario` | Calendario. `mes`, `dia` y `actividad`; `desde` y `hasta` se conservan sin aplicarse |
| `/rutas/:id` | Detalle |

- El detalle se carga aparte (`React.lazy`), para que Leaflet y Recharts no pesen en las demás páginas.
- La lista usa `useInfiniteQuery`. La caché de TanStack Query conserva las páginas al volver del detalle, y ya se vacía al cambiar de cuenta.
- Al cambiar de parciales se mantienen los datos anteriores hasta que llegan los nuevos.
- El calendario es una tabla, con un botón en cada día con rutas y su descripción completa como nombre accesible. En pantallas estrechas muestra los iconos y la distancia siempre en kilómetros, sin unidad y con una nota que lo indica: mezclar metros y kilómetros sin unidad sería ambiguo.
- `safeReturn` devuelve `/rutas` cuando no hay destino válido.

### 12. Pruebas

Los tests de Playwright **interceptan todas las peticiones a otros dominios** y responden con una imagen propia: ni la CI ni quien desarrolla contacta con los proveedores. Así se comprueba también qué se pide y con qué cabeceras.

Los recorridos son ficticios y salen de los generadores existentes.

## Risks / Trade-offs

- [El proveedor conoce la zona que se mira y la dirección de la instalación] → Aviso junto al mapa, «Sin mapas» a mano y explicación en la guía.
- [Un proxy que envíe `Referrer-Policy: no-referrer` hace que OpenStreetMap rechace las imágenes] → La guía lo explica y el recorrido se ve igualmente.
- [Las teselas públicas no garantizan disponibilidad] → Aviso, recorrido visible y otros dos proveedores.
- [Recharts trae varias dependencias y peso] → Carga aparte. Ya estaba acordado en el stack.
- [Subir el JSON descargado de una ruta GPX la sustituye, y su original pasa a ser ese JSON] → Es la regla vigente; las cifras no cambian, salvo décimas de segundo en el tiempo activo. Subir después el JSON auténtico de la app crearía otra ruta, porque su identificador es distinto. Aceptado por improbable.
- [Dos descargas máximas a la vez ocupan memoria: cada trazado se lee entero] → Aceptado para uso doméstico, como en la importación.
- [Las rutas ya importadas en desarrollo no tienen miniatura] → Se ve el icono; reemplazarlas la crea.

## Migration Plan

1. Hacer una copia de seguridad.
2. Actualizar la imagen. Al arrancar se añade la columna; no hay variables nuevas.

**Vuelta atrás:** revertir una vez la última migración con la imagen nueva. Solo se pierden las miniaturas. La guía debe sumar esta migración a los pasos para volver a versiones anteriores: cuatro para la anterior a la importación y seis para la 0.1.0.
