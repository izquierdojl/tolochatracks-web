# Design

## Context

El motivo, las decisiones de producto y lo que queda fuera están en `proposal.md`. Condicionan el diseño:

- Las operaciones son objetos `RouteDefinition` (`apps/api/src/routes/define.ts`). `registerRoutes` aplica a todas `express.json()`, con su límite de 100 KB, después de comprobar la identidad.
- Un test recorre las operaciones publicadas y comprueba el acceso: las nuevas quedan cubiertas solas.
- La referencia de los cálculos es `lib/core/calculos/calculos_ruta.dart` de la app, versión **0.13.3** (commit `54c4961`). Las reglas de lectura están en `lib/core/models/sesion.dart` y `punto_ruta.dart`.
- La app filtra los puntos imprecisos y los saltos **antes de exportar**. «Todos los puntos» son todos los del archivo.
- El GPX de la app no lleva precisión, velocidad, tiempo activo, hora de fin ni identificador. Por eso el GPX y el JSON de una misma ruta pueden dar cifras algo distintas: no son los mismos datos.

Comprobado el 27/12/2026 con Node 26.14 y MariaDB 12.3.4:

- `max_allowed_packet` vale 16 MB y `mysql2` envía los binarios en hexadecimal, al doble de tamaño. Insertar 7 MB funciona; 9 MB falla con `ER_NET_PACKET_TOO_LARGE`.
- Con `rutas` apuntando a `archivos` sin cascada, MariaDB **impide borrar la cuenta** (`ER_ROW_IS_REFERENCED_2`). Con cascada en todas las claves foráneas, se borra todo.
- `saxes` lee un GPX de 25 MB (231 000 puntos) en unos 0,5 s y rechaza las entidades declaradas en el archivo. Ese GPX ocupa 2,7 MB comprimido.

## Goals / Non-Goals

**Goals:**

- Que los cálculos sean funciones puras, sin base de datos ni HTTP, comparables con Dart.
- Que el cambio 4 pueda pintar el detalle sin tocar los cálculos.
- Que ningún archivo admitido bloquee el servidor ni quede guardado a medias.

**Non-Goals:**

- Consultar puntos sueltos con SQL o buscar por zona geográfica.
- Recalcular en bloque las rutas cuando cambie la fórmula. Se deja anotada la versión para poder hacerlo.

## Decisions

### 1. Organización

```text
apps/api/src/
  calculations/   filtros, movimiento, resumen, parciales y series (puro)
  imports/        lectura JSON y GPX, coincidencia y guardado
  tracks/         consulta de las cifras de una ruta
  routes/imports.ts, routes/tracks.ts
```

Se sigue el convenio de `cuentas-y-acceso`: dominio en español en tablas, direcciones y campos JSON; identificadores del código en inglés.

### 2. Un archivo por petición, sin multipart

`POST /api/v1/importaciones`, con acceso `account`. El cuerpo es el archivo tal cual, como `application/octet-stream`.

- `RouteDefinition` gana un campo opcional, `rawBody: { limit }`. Con él, `registerRoutes` usa `express.raw({ type: () => true, limit })` **en lugar** de `express.json()`, y OpenAPI documenta el cuerpo binario. La comprobación de identidad sigue yendo antes de leer el cuerpo.
- El límite es de 25 × 1024 × 1024 bytes.
- El formato se decide por el contenido, sin contar la marca BOM ni los espacios iniciales: `{` es JSON y `<` es GPX.
- El límite de 100 archivos es de la web. Cada petición es independiente, así que la API no lo necesita.
- El nombre del archivo no se envía: incluye fecha e identificador y acabaría en registros. La web ya lo conoce.

**Alternativas:** `multipart/form-data` exige otra dependencia. Enviar todos los archivos juntos podría llegar a 2,5 GB y mezclaría sus fallos.

### 3. Respuesta de la importación

200 siempre que el archivo se pueda leer, aunque se rechacen rutas:

```json
{
  "formato": "gpx",
  "resultados": [
    {
      "indice": 0,
      "nombre": "Vuelta al embalse",
      "estado": "importada",
      "ruta": {
        "id": 7, "inicio": "2026-05-01T08:00:00.000Z", "actividad": "senderismo",
        "distanciaMetros": 8421.5, "tiempoActivoSegundos": 7260
      },
      "reemplazable": false,
      "motivo": null,
      "avisos": [{ "codigo": "POINTS_DISCARDED", "mensaje": "Se han descartado 3 puntos sin hora o coordenadas válidas" }]
    }
  ]
}
```

- `estado`: `importada`, `reemplazada`, `repetida` o `rechazada`.
- `ruta`: en `repetida`, la que ya existía; en `rechazada`, `null`.
- `motivo`: `{ codigo, mensaje }` en `rechazada` y `repetida`; si no, `null`.

| Motivo de rechazo | Cuándo |
|---|---|
| `NEWER_FORMAT` | JSON de formato posterior al 3. Se comprueba antes que lo demás |
| `INVALID_ROUTE` | Sin identificador (o de más de 100 caracteres) o sin inicio válido |
| `UNFINISHED_ROUTE` | JSON sin `fin` válido |
| `NO_TIMES` | Ningún punto del track tiene hora |
| `TOO_FEW_POINTS` | Menos de 2 puntos válidos |
| `TOO_LONG` | Más de 90 días entre extremos, incluidos inicio y fin, o de tiempo activo |

Se comprueban en ese orden. Motivos de repetida: `ALREADY_IMPORTED` y `BETTER_VERSION_EXISTS` (GPX frente a JSON, con `reemplazable: false`). Avisos: `POINTS_DISCARDED` y `REPLACED_GPX`.

Los fallos del archivo completo usan el formato de error común: 413 `PAYLOAD_TOO_LARGE` y 422 `UNSUPPORTED_FILE`, `UNREADABLE_FILE` o `NO_TRACKS`. Un JSON válido sin una lista `puntos` es `UNSUPPORTED_FILE`. No se usa `INVALID_JSON`, porque el cuerpo es un archivo y no la petición.

### 4. Lectura del JSON

Mismas reglas que `Sesion.desdeJson`:

- `formato` ausente o no numérico equivale a 2.
- Los números admiten texto (`"41.2"`); los que no sean finitos quedan sin valor.
- Un punto sin `lat`, `lon` o `t` válidos se descarta. Aquí además se cuenta para el aviso.
- Los puntos se ordenan por hora con un orden estable.
- Con formato 3 se respeta `seg`; con uno anterior, empieza un tramo tras un hueco **mayor** de 60 segundos.
- Actividad desconocida: `otras`. `duracionSegundos` ausente, no numérica o negativa: 0.

Diferencias deliberadas, que la app nunca genera: una hora sin zona se interpreta como UTC, y una altitud de más de 100 000 metros en valor absoluto se ignora.

`JSON.parse` incluye en su error un fragmento del texto. Se captura y se sustituye por `UNREADABLE_FILE`, sin registrarlo ni adjuntarlo como causa.

### 5. Lectura del GPX

Se añade **`saxes` 6** (ISC, con `xmlchars` como única dependencia). Lee por partes, distingue espacios de nombres, incluye tipos y no resuelve entidades declaradas por el archivo.

- Se reconoce el elemento raíz `gpx` y se comparan los nombres locales, para admitir GPX 1.0, 1.1 y prefijos.
- El texto se decodifica con `TextDecoder` según el BOM o la declaración XML; por defecto, UTF-8. Una codificación desconocida es `UNREADABLE_FILE`.
- Solo cuentan `trk/trkseg/trkpt` con `lat`, `lon`, `ele` y `time`. Se ignoran `rte`, `wpt` y las extensiones, incluidas la velocidad y la precisión.
- Los puntos de cada track se ordenan por hora. Empieza un tramo cuando cambia el `trkseg` o hay un hueco mayor de 60 segundos.
- Inicio y fin son la hora del primer y del último punto. El tiempo activo es la suma, tramo a tramo, de su último punto menos el primero.
- `trk/name` se recorta a 200 caracteres. Se ignora si el atributo `creator` es `TolochaTracks`.

| Actividad | Valores de `trk/type`, sin distinguir mayúsculas y con `_`, `-` y espacio equivalentes |
|---|---|
| `correr` | `running`, `run`, `correr`, `trail_running`, `street_running`, `track_running`, `treadmill_running` |
| `caminar` | `walking`, `walk`, `caminar`, `casual_walking`, `speed_walking` |
| `senderismo` | `hiking`, `hike`, `senderismo` |
| `bicicleta` | `cycling`, `biking`, `ride`, `bicicleta`, `road_biking`, `mountain_biking`, `gravel_cycling` |
| `otras` | Cualquier otro, incluidos los códigos numéricos |

**Alternativas:** `fast-xml-parser` añade seis dependencias y crea el árbol completo en memoria. `sax` 2 es algo más rápido, pero acaba de publicar esa versión y no incluye tipos. `saxes` no se publica desde 2022, aunque su cometido es estable.

### 6. Modelo de datos

Tres migraciones, con un único `CREATE TABLE` cada una.

`0003_crear_archivos`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `int unsigned` autoincremental | |
| `cuenta_id` | `int unsigned` | Clave foránea a `cuentas`, en cascada |
| `tipo` | `varchar(20)` | `original` o `trazado` |
| `bytes` | `int unsigned` | Tamaño sin comprimir |
| `creado_en` | `datetime(3)` | |

`0004_crear_archivos_partes`

| Columna | Tipo | Notas |
|---|---|---|
| `archivo_id`, `numero` | `int unsigned`, `smallint unsigned` | Clave primaria. Foránea a `archivos`, en cascada |
| `datos` | `mediumblob` | Hasta 1 MiB del contenido comprimido con gzip |

`0005_crear_rutas`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `int unsigned` autoincremental | |
| `cuenta_id` | `int unsigned` | Foránea a `cuentas`, en cascada |
| `original_id`, `trazado_id` | `int unsigned` | Foráneas a `archivos`, **en cascada** (ver Context) |
| `origen` | `varchar(10)` | `json` o `gpx` |
| `app_id` | `varchar(100)` `utf8mb4_bin`, admite nulo | Identificador del JSON. Único junto a `cuenta_id` |
| `actividad` | `varchar(20)` | |
| `nombre` | `varchar(200)`, admite nulo | |
| `inicio`, `fin` | `datetime(3)` | |
| `primer_punto_en`, `ultimo_punto_en` | `datetime(3)` | Índice por `cuenta_id` y `primer_punto_en` |
| `primera_lat`, `primera_lon`, `ultima_lat`, `ultima_lon` | `double` | Para detectar repetidas |
| `distancia`, `velocidad_media`, `velocidad_maxima`, `desnivel_positivo`, `desnivel_negativo` | `double` | Metros y m/s |
| `velocidad_media_total`, `velocidad_media_movimiento`, `altitud_minima`, `altitud_maxima` | `double`, admiten nulo | |
| `tiempo_activo_ms`, `tiempo_total_ms` | `bigint` | |
| `puntos`, `puntos_validos` | `int unsigned` | |
| `calculo_version` | `smallint unsigned` | Empieza en 1 |
| `importada_en` | `datetime(3)` | |

- **Trazado en un documento y no en una fila por punto.** Es un JSON por columnas (`lat`, `lon`, `t`, `alt`, `prec`, `vel`, `rumbo`, `seg`, más inicio y fin), comprimido. Los puntos siempre se leen juntos; una fila por punto daría cientos de miles por ruta. Los decimales se conservan exactos.
- **Horas en microsegundos** dentro del trazado, como enteros. La app los usa, y truncar a milisegundos antes de restar cambiaría algunas duraciones. Las columnas `datetime(3)` sirven para buscar y mostrar.
- **En partes de 1 MiB**, para no depender de `max_allowed_packet` al guardar, copiar ni restaurar.
- **Resumen en columnas**, para que la lista y las estadísticas de los cambios 4 y 5 no abran los trazados. El detalle se calcula al pedirlo.
- Un archivo original puede pertenecer a varias rutas, las de un GPX con varios tracks.
- `notas` y `etiquetas` las creará el cambio 4.

### 7. Rutas repetidas y concurrencia

Se lee y se calcula todo antes de abrir la transacción. Dentro, con aislamiento `read committed`:

1. Bloquear la fila de la cuenta con `SELECT ... FOR UPDATE`. Así las importaciones de una cuenta van de una en una y no aparecen duplicados.
2. Para cada ruta, buscar su coincidencia:
   - JSON: primero por `app_id`; si no hay, entre las de origen `gpx` por sus extremos.
   - GPX: por sus extremos, entre todas.
3. Insertar, reemplazar u omitir.

Los extremos son el primer y el último punto **guardados**, sin filtros de calidad. No se compara `inicio`, que en el JSON es la hora de pulsar el botón y no la del primer punto. Se filtra por hora con el índice y la distancia se mide con Haversine. Los márgenes son inclusivos. Si hay varias coincidencias, se usa la de menor `id`.

El original solo se guarda si alguna ruta del archivo lo usa. Cualquier error deshace el archivo completo.

### 8. Reemplazo

`POST /api/v1/importaciones?reemplazar=7`, con el mismo archivo. Solo se procesan las rutas del archivo que coincidan con la 7; las demás no aparecen en la respuesta.

- 404 si la ruta no existe o es de otra cuenta. 409 `ROUTE_MISMATCH` si nada coincide, o si es un GPX sobre una ruta JSON.
- Es un `UPDATE` de la misma fila: solo cambia lo que procede del archivo. Conserva `id` y el resto de columnas, incluidas las que añada el cambio 4. `nombre` se conserva si existe; si es nulo, toma el nuevo.
- Primero se apunta la ruta a los archivos nuevos y después se borran los anteriores. El original, solo si no lo usa otra ruta. **Con las claves en cascada, invertir el orden borraría la ruta.**

El reemplazo automático de un GPX por su JSON usa el mismo código.

### 9. Cálculos

Se traduce `calcularEstadisticas` función a función, incluidos sus umbrales. Queda fuera `DetectorActuacionGrabacion`.

- Entradas y salidas en metros, segundos y m/s. La app devuelve las series en kilómetros, minutos y km/h: se convierten al comparar.
- Las duraciones se restan en microsegundos y se truncan a milisegundos donde lo hace Dart con `inMilliseconds`.
- Las series se reducen a 240 muestras, como en la app.

El código original recorre toda la ventana de 12 segundos en cada punto. Con 200 000 puntos separados por 1 ms serían miles de millones de operaciones. Se evita sin cambiar los resultados:

- Las ventanas avanzan con un índice, sin eliminar el primer elemento de la lista.
- El recorrido de la ventana se suma como en Dart hasta 64 puntos. Con más se usan sumas acumuladas, cuya diferencia está en el último decimal. La app graba como mucho un punto por segundo.
- El inicio de la ventana de 10 segundos de la serie de velocidad solo avanza.

El límite de 90 días acota los parciales y la distancia por minuto, que crecen con la duración. Todo se ejecuta en el hilo principal. **Alternativa:** un hilo aparte (`worker_threads`); se descarta mientras se cumpla el límite de la spec, que tiene su propio test.

### 10. Consulta de las cifras

`GET /api/v1/rutas/:id/estadisticas?modo=distancia&paso=1000`, con acceso `account`.

- `modo`: `distancia` (por defecto) o `tiempo`. Pasos en metros: 100, 200, 500, 1000, 5000, 10000. En segundos: 60, 300, 600, 900, 1200, 1800, 2700, 3600. Por defecto, 1000 y 300.
- Devuelve `ruta` (identificador, nombre, actividad, inicio, fin), `resumen`, `parciales`, `porMinuto` y `series` (`distancia`, `velocidad`, `velocidadTiempo`, `altitud`, `altitudTiempo`, cada una como lista de `{x, y}`).
- La consulta filtra siempre por `id` **y** `cuenta_id`.

### 11. Cifras de referencia

El código Dart importa Flutter, así que no se ejecuta suelto ni en la CI. Un script las genera a mano y el resultado se guarda en el repositorio:

1. `scripts/reference/routes.ts` crea las rutas ficticias con una semilla fija.
2. `npm run reference:update -- <carpeta de la app>` clona la app en una carpeta temporal, en el commit fijado, copia allí `scripts/reference/generate_test.dart` y lo ejecuta con `flutter test`. No modifica la copia de la app.
3. Entradas y resultados quedan en `apps/api/test/fixtures/reference/`, con la versión y el commit de la app.

Casos: una ruta por actividad; pausas con desplazamiento; precisión de 40 m y peor; saltos; parada larga; sin altitud; sin velocidad; formato 2 con huecos; inicio con microsegundos; 2 puntos; sin movimiento; más de 240 muestras. Cada caso incluye los 14 pasos de parciales.

Se evitan horas repetidas, porque la ordenación de Dart no es estable. **No se copian los fixtures de la app**, que proceden de rutas reales.

La tolerancia es de 1e-9 relativa, o absoluta cerca de 0: el seno y el arcoseno de Dart y de Node pueden diferir en el último bit.

### 12. Web

Página `/importar`, con acceso de cuenta, y enlace «Importar» en la navegación.

- La cola es una función o clase sin React, comprobable, que sube los archivos de uno en uno. Guarda los `File` en memoria para reintentar y reemplazar.
- `api()` admite un cuerpo binario y un plazo propio: 5 minutos para subir, 30 segundos para lo demás.
- Un 413 sin el formato de error de la API procede del proxy y tiene su propio mensaje.
- Un `UNAUTHENTICATED` detiene la cola; `SessionWatcher` ya lleva a la pantalla de acceso.
- `beforeunload` avisa al cerrar o recargar con archivos pendientes. Navegar dentro de la web detiene los pendientes, y la página lo advierte.
- El progreso y el resumen final se anuncian con `aria-live`.
- Distancia, duración y fecha siguen los formatos de `lib/core/utilidades/formato.dart`, con la fecha en la zona horaria de la cuenta.
- La portada deja de anunciar la importación como pendiente.

### 13. Pruebas

| Ámbito | Herramienta |
|---|---|
| Cálculos, lectura de JSON y GPX, cola y formatos | Vitest, sin base de datos |
| Guardado, repetidas, concurrencia, privacidad y tamaños máximos | Vitest contra MariaDB |
| Página de importación | Playwright con la API real |

Los archivos de prueba se generan en código. Los recorridos son ficticios.

## Risks / Trade-offs

- [Las cifras difieren de las de la app] → Comparación automática de todos los casos y pasos, con la versión de la app anotada.
- [La app cambia sus cálculos] → Se actualiza el commit fijado, se regeneran las referencias y se sube `calculo_version`. Recalcular lo guardado será otro cambio.
- [Un archivo máximo ocupa el hilo principal unos segundos] → Test con límite de 5 segundos. Si no se cumple, se pasa a un hilo aparte.
- [Varias subidas grandes a la vez ocupan memoria] → La web sube de una en una y cada archivo tiene límite. Aceptado para un uso doméstico.
- [Un proxy limita el tamaño: Nginx, a 1 MB por defecto] → La guía incluye `client_max_body_size` y la web lo explica.
- [Las claves en cascada pueden borrar una ruta al borrar su archivo] → Un único punto del código borra archivos, después de reapuntar, y hay tests de original propio y compartido.
- [Dos rutas distintas con los mismos extremos se toman por repetidas] → Muy improbable con ±1 s y ±10 m. Se omiten sin perder nada.
- [La base de datos crece con los originales] → Van comprimidos, a una décima parte en la prueba realizada.

## Migration Plan

1. Hacer una copia de seguridad.
2. Con Nginx, añadir `client_max_body_size 26m;`.
3. Actualizar la imagen. Al arrancar se crean las tres tablas; no cambia ninguna existente ni hay variables nuevas.

**Vuelta atrás:** revertir tres veces la última migración con la imagen nueva. **Se borran todas las rutas importadas**; las cuentas se conservan.
