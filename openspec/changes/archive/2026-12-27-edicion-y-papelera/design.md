# Design

## Context

El motivo, las decisiones de producto y los supuestos están en `proposal.md`. Condicionan el diseño:

- Hasta ahora solo escribe la importación, en una transacción `read committed` que bloquea la fila de la cuenta (`imports/import.ts`).
- Las cifras del listado son columnas de `rutas`; las del detalle se calculan al pedirlas desde el trazado. Ambas dependen de la actividad por la velocidad máxima admisible (`MAX_SPEED`). El trazado guardado no contiene la actividad.
- `rutas_app` es única por cuenta e identificador de la app: una ruta en la papelera lo sigue ocupando.
- Las claves de `rutas` hacia `archivos` borran en cascada: borrar un archivo antes que su ruta borraría también las demás rutas que lo usan.
- `deleteUnusedFile` ya conserva un archivo mientras lo use cualquier fila de `rutas`, así que las de la papelera protegen el original compartido sin más código.
- No existe ninguna tarea periódica.

Comprobado el 27/12/2026 en MariaDB 12.3.4:

- `utf8mb4_uca1400_as_ci` iguala «Monte» y «monte», y distingue «Aragon» de «Aragón», «n» de «ñ» y dos emojis distintos. Funciona en una clave única.
- `LIKE` con `utf8mb4_uca1400_ai_ci` encuentra «Peñarroya» con «penarroya» y «Aragón» con «aragon», y admite `\%` como carácter literal.

En la app, `Sesion.desdeJson` ignora los campos que no conoce.

## Goals / Non-Goals

**Goals:**

- Que olvidar el filtro de la papelera en una consulta sea difícil y lo detecte un test.
- Que ningún fallo a mitad deje una ruta sin sus archivos ni archivos sin ruta.
- Que las cifras guardadas correspondan siempre a los puntos y a la actividad de la fila.

**Non-Goals:**

- Guardar la actividad original del archivo: solo se guarda si se ha corregido.
- Un sistema general de tareas programadas.

## Decisions

### 1. Organización

```text
apps/api/src/
  tracks/scope.ts      rutas visibles y rutas en la papelera de una cuenta
  tracks/lock.ts       transacción que bloquea la cuenta
  tracks/edit.ts       cambio de datos y actividad
  tracks/search.ts     texto -> condiciones
  tracks/trash.ts      enviar, listar, restaurar, borrar y purgar
  tags/names.ts        normalización y límites (puro)
  tags/tags.ts         consultar, asignar, renombrar, unir y eliminar
  purge.ts             tarea periódica
  routes/tags.ts, routes/trash.ts
apps/web/src/
  tracks/selection.ts            selección (puro)
  components/tracks/             formulario, selector de etiquetas y barra de selección
  pages/TagsPage.tsx, TrashPage.tsx
```

### 2. Datos

Una migración por cada cambio de esquema:

| Migración | Cambio |
|---|---|
| `0007_anadir_actividad_corregida` | `rutas.actividad_corregida boolean not null default 0` |
| `0008_anadir_notas` | `rutas.notas text null` |
| `0009_anadir_eliminada` | `rutas.eliminada_en datetime(3) null` |
| `0010_crear_etiquetas` | `etiquetas(id, cuenta_id, nombre varchar(40) collate utf8mb4_uca1400_as_ci)`, única por `(cuenta_id, nombre)`, en cascada desde `cuentas` |
| `0011_crear_rutas_etiquetas` | `rutas_etiquetas(ruta_id, etiqueta_id)`, clave primaria ambas, en cascada desde `rutas` y desde `etiquetas` |

- `eliminada_en` nula significa que la ruta está en el historial. La caducidad se calcula, no se guarda.
- No se añaden índices sobre `notas` ni `eliminada_en`: todo se busca dentro de una cuenta, con unos miles de filas, y la purga recorre la tabla una vez cada hora.
- **Alternativa:** mover las rutas borradas a otra tabla. Se descarta porque duplicaría columnas y claves, y el original compartido dejaría de estar protegido.
- **Alternativa:** etiquetas como texto en `rutas`. Se descarta porque renombrar obligaría a reescribir todas las rutas.

### 3. Rutas visibles y papelera

`scope.ts` es el único módulo que empieza una consulta sobre `rutas` para leerlas o editarlas:

- `visibleRoutes(db, accountId)`: cuenta y `eliminada_en is null`.
- `trashedRoutes(db, accountId, now)`: cuenta y `eliminada_en > now - 30 días`.

`filtered` (lista, totales y calendario) y `loadRoute` (cifras, trazado y descargas) parten de `visibleRoutes`. Solo acceden a la tabla sin pasar por él la inserción y las actualizaciones por identificador de una fila ya bloqueada, `deleteUnusedFile`, la purga y el recuento de `listTags`, que une `rutas_etiquetas` con `rutas` y filtra la cuenta y la papelera en la propia unión.

Un test recorre todas las operaciones publicadas con `/rutas/:id` y comprueba que responden 404 con una ruta de la papelera. Una operación nueva queda cubierta sin tocarlo.

El plazo es de `30 × 24` horas en instantes UTC. El instante actual llega siempre de la función `now` inyectada, también en la purga, para poder probar el límite exacto.

### 4. Escrituras

Todas usan `withAccountLock`: la transacción `read committed` que bloquea la fila de la cuenta, extraída de la importación, dentro de `retryDeadlock`. Las escrituras de una cuenta van de una en una, así que comprobar y escribir no compiten con otra importación, edición, restauración o purga.

Los errores de la base de datos pueden llevar nombres o notas en su mensaje, y el registro escribe la traza, que lo incluye. `withoutData`, hoy en `routes/imports.ts`, pasa a un módulo común y envuelve todas las escrituras de este cambio y la purga.

### 5. Operaciones

Todas con acceso `account`. Los cuerpos rechazan campos desconocidos.

| Operación | Entrada | Respuesta |
|---|---|---|
| `GET /rutas` | añade `texto` y `etiqueta` (identificador, repetible hasta 20 veces) | cada ruta añade `etiquetas: [{id, nombre}]` |
| `GET /rutas/calendario` | añade `texto` y `etiqueta` | la actual |
| `GET /rutas/:id/estadisticas` | la actual | `ruta` añade `notas` y `etiquetas` |
| `PATCH /rutas/:id` | `{nombre?, notas?, actividad?, etiquetas?: [nombre]}` | `{id, nombre, notas, actividad, etiquetas}` |
| `POST /rutas/etiquetas` | `{rutas: [id], anadir?: [nombre], quitar?: [id]}` | 204 |
| `POST /rutas/papelera` | `{rutas: [id]}` | 204 |
| `GET /etiquetas` | | `{etiquetas: [{id, nombre, rutas}]}` |
| `PATCH /etiquetas/:id` | `{nombre, unir?: boolean}` | `{id, nombre}` de la que queda |
| `DELETE /etiquetas/:id` | | 204 |
| `GET /papelera` | `cursor` | `{rutas, siguiente, total}`; cada ruta añade `origen`, `eliminadaEn` y `caducaEn` |
| `POST /papelera/restaurar` | `{rutas: [id]}` | 204 |
| `DELETE /papelera/:id` | | 204 |
| `DELETE /papelera` | | `{rutas: número}` |
| `POST /importaciones` | añade `restaurar=<id>`, incompatible con `reemplazar` | estados nuevos `papelera` y `restaurada` |

- En `PATCH /rutas/:id`, `etiquetas` es la lista completa que debe quedar. En el lote, `anadir` y `quitar` son diferencias, y al menos una debe tener elementos.
- Los identificadores repetidos de un lote cuentan una vez.
- Los lotes cuentan las filas disponibles con la cuenta bloqueada; si faltan, `ROUTES_UNAVAILABLE` sin indicar cuáles, para no revelar si existen en otra cuenta.
- Una etiqueta ajena o inexistente da 404 al escribir y una lista vacía al filtrar.
- La papelera se pagina como la lista, con `eliminada_en` e `id` descendentes y el mismo formato de referencia.
- **Alternativa:** `DELETE /rutas/:id` para enviar a la papelera. Se descarta porque el lote haría falta igualmente y habría dos caminos para lo mismo.

### 6. Textos y etiquetas

- **Nombre y notas:** se normalizan a NFC, se quitan los caracteres de control. Las notas conservan el tabulador y el salto de línea; en el nombre y las etiquetas pasan a ser un espacio, para no juntar palabras, `\r\n` pasa a `\n` y se recortan los extremos. Vacío equivale a nulo. Los límites cuentan caracteres Unicode, no unidades UTF-16.
- **Etiquetas:** igual, además de reducir los espacios seguidos a uno.
- La importación aplica las mismas funciones a los nombres de los GPX y a los datos del JSON, pero recorta u omite en lugar de rechazar.
- **La igualdad la decide MariaDB**, no JavaScript: se busca o inserta cada nombre bajo la clave única y se quitan los repetidos por identificador. Así no hay dos definiciones de «la misma etiqueta».
- El límite de 20 se comprueba después de asignar y antes de confirmar la transacción: si se supera, se deshace todo, incluidas las etiquetas creadas. En `PATCH /rutas/:id` se rechaza ya en la validación, con un máximo de 20 elementos en la lista.
- **Unir:** copiar a la otra las rutas que falten y borrar la renombrada. Queda la etiqueta que ya tenía ese nombre.

### 7. Cambio de actividad

1. Se leen la ruta y su trazado, y se calculan el resumen y la miniatura fuera de la transacción: una ruta máxima puede tardar segundos.
2. Con la cuenta bloqueada se comprueba que `trazado_id` sigue siendo el mismo. Si no, se repite desde el principio, tres veces como máximo; después, 409 con `ROUTE_CHANGED`.
3. Se guardan la actividad, `actividad_corregida = 1`, las cifras, la miniatura y `calculo_version`, junto con los demás campos de la petición.

`tiempo_activo_ms`, `inicio` y `fin` no dependen de la actividad y no cambian. Las columnas que sí dependen salen de una función común con `columns()`, para que importar y corregir no puedan divergir. Si la actividad recibida es la que ya tiene, se trata como si no se hubiera enviado.

### 8. Reemplazo con la actividad corregida

`replace` recibe la ruta preparada con la actividad del archivo. Si la guardada está corregida y es distinta, se vuelven a calcular el resumen y la miniatura con ella dentro de la transacción. Es un caso raro, y hacerlo antes exigiría identificar la ruta sin el bloqueo. El trazado y el original no dependen de la actividad.

Nombre, notas y etiquetas siguen la regla que ya tenía el nombre: los del archivo solo se usan si la ruta no los tiene.

### 9. Importación y papelera

El orden de búsqueda, con la cuenta bloqueada:

1. Se eliminan definitivamente las rutas caducadas de esa cuenta. Sin esto, su identificador de la app impediría importar la ruta como nueva.
2. JSON: por identificador de la app, visible o en la papelera; si no, una visible de origen GPX por extremos, que se reemplaza como hasta ahora; si no, una de la papelera de origen GPX por extremos.
3. GPX: una visible por extremos; si no, una de la papelera por extremos.

Si la encontrada está en la papelera, el resultado es `papelera`, con `reemplazable: false`.

`restaurar=<id>` busca esa ruta en la papelera (404 si no está) y comprueba que alguna del archivo coincide con ella: por identificador si ambas son JSON y por extremos en los demás casos. Pone `eliminada_en` a nulo y, si el archivo es un JSON y la ruta era GPX, llama a `replace` en la misma transacción, con el aviso `REPLACED_GPX`. Si no, no se escribe nada más, aunque el archivo sea distinto.

**Alternativa:** que la web llame a `POST /papelera/restaurar` y suba después el JSON. Se descarta porque un fallo intermedio dejaría la ruta restaurada sin actualizar.

### 10. Borrado definitivo y purga

`destroyRoutes(trx, accountId, ids)` es el único código que borra rutas: primero la fila y después `deleteUnusedFile` con su trazado y su original. El orden contrario borraría en cascada las rutas que comparten el original.

`purge.ts`:

- Se ejecuta después de empezar a atender peticiones, para que una purga larga no retrase el arranque, y se repite cada hora con un temporizador que no impide parar el proceso. Una ejecución no empieza si la anterior sigue en marcha.
- Busca las rutas caducadas de todas las cuentas y borra **una por transacción**, con el bloqueo de su cuenta y comprobando de nuevo que sigue caducada.
- Entre rutas comprueba si se ha pedido parar. `stop` cancela el temporizador y espera a la transacción en curso antes de cerrar la base de datos.
- Registra solo cuántas ha borrado. Si una ruta falla, sigue con las demás, registra una vez por pasada cuántas han fallado y el código del primer error, y las reintenta en la siguiente ejecución.

**Alternativa:** el programador de eventos de MariaDB. Se descarta porque está desactivado por defecto y no conoce la regla de los archivos compartidos.

Vaciar la papelera se hace en una sola transacción: o desaparecen todas o ninguna.

### 11. Búsqueda

El texto se divide por espacios, hasta 200 caracteres en total. Por cada palabra se añade `(nombre like ? or notas like ?)` con `utf8mb4_uca1400_ai_ci`, escapando `\`, `%` y `_`. Cada palabra puede estar en un campo distinto. Las etiquetas se filtran con un `exists` por cada una, unido a `etiquetas` y a su cuenta.

**Alternativa:** índice `FULLTEXT`. Se descarta porque busca palabras completas, ignora las cortas y no aporta nada con unos miles de filas.

### 12. Descargas

- **JSON:** `nombre`, `notas` y `etiquetas` (lista de nombres), solo si tienen valor, antes de `puntos`. `formato` sigue siendo 3.
- **GPX:** `trk/desc` con las notas, entre `name` y `type`, y `metadata/keywords` con las etiquetas separadas por comas, después de `time`. Es el orden que exige el esquema 1.1.
- El original no cambia.

### 13. Web

| Dirección | Contenido |
|---|---|
| `/rutas` | añade `texto` y `etiqueta` (repetible) a la dirección, y el modo de selección, que no se guarda en ella |
| `/rutas/:id` | notas, etiquetas, «Editar» y «Enviar a la papelera» |
| `/etiquetas`, `/papelera` | páginas nuevas, enlazadas desde la cabecera del historial |

- **Formulario:** dentro de la página, no en una ventana, para que Escape no descarte unas notas largas. Solo envía los campos cambiados. `beforeunload` avisa si hay cambios; no se interceptan los enlaces internos.
- **Selector de etiquetas:** un campo con `<datalist>` y una lista de elegidas con su botón de quitar. Intro o una coma añaden la escrita. Sin dependencias.
- **Filtros:** `withParams` admite valores repetidos. El texto se aplica 300 ms después de dejar de escribir. Una etiqueta de la dirección que no esté en `GET /etiquetas` se ignora, como los demás filtros no válidos.
- **Selección:** se guarda por identificador y se vacía al cambiar los filtros, al pasar al calendario o al terminar una acción. Las tarjetas muestran una casilla en lugar de actuar como enlace.
- **«Deshacer»:** un aviso con `role="status"` que permanece hasta usarlo, cerrarlo o cambiar de página. No desaparece solo, para que dé tiempo a cualquier persona. Desde el detalle se pasa a `/rutas` con el identificador en el estado de la navegación.
- **Caché:** cada escritura invalida el historial, el calendario, las etiquetas, la papelera y, si procede, el detalle. Las páginas ya cargadas de la lista se vuelven a pedir, no se pierden.
- **Importación:** el trabajo de la cola pasa de `replace` a una acción, `replace` o `restore`, con el mismo recorrido.

## Risks / Trade-offs

- [Una consulta futura podría olvidar la papelera] → Módulo único de acceso y test sobre todas las operaciones con `/rutas/:id`.
- [El original de un GPX con varias rutas conserva el recorrido de una eliminada] → Aviso en la confirmación y en la guía. Editar el archivo dejaría de ser el original.
- [Las copias de seguridad conservan las rutas eliminadas, y al restaurarlas vuelven] → Se explica en la guía. La purga vuelve a borrar las que hayan caducado.
- [El texto buscado viaja en la dirección y puede quedar en el registro de un proxy] → La aplicación no lo registra; la guía lo advierte. Enviarlo en el cuerpo impediría conservar el filtro al recargar.
- [Un GPX compartido lleva las notas] → Aviso junto a las descargas.
- [Reemplazar una ruta máxima con la actividad corregida calcula con la cuenta bloqueada] → Solo afecta a las escrituras de esa cuenta durante unos segundos.
- [Vaciar una papelera enorme es una transacción larga] → Bloquea solo a esa cuenta, y las rutas son pocas en uso doméstico.
- [Dos pestañas pueden pisarse el mismo campo] → Aceptado: gana el último guardado.
- [Los nombres importados antes no están normalizados a NFC] → Solo afecta a buscar nombres con acentos descompuestos, poco habituales. Guardar el nombre lo corrige.

## Migration Plan

1. Hacer una copia de seguridad.
2. Actualizar la imagen. Al arrancar se aplican las cinco migraciones; no hay variables nuevas. Las rutas existentes quedan sin notas ni etiquetas, con la actividad sin corregir y fuera de la papelera.

**Vuelta atrás:** revertir cinco veces con la imagen nueva. Se pierden las notas, las etiquetas y la marca de actividad corregida; la actividad y sus cifras se conservan. **Las rutas de la papelera vuelven al historial:** quien no lo quiera debe vaciarla antes. La guía suma cinco a los pasos actuales: 6 para la versión anterior al historial, 9 para la anterior a la importación y 11 para la 0.1.0.
