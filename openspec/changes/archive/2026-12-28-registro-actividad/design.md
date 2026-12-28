# Design

## Context

El motivo, las decisiones de producto y los supuestos están en `proposal.md`. Condicionan el diseño:

- Las escrituras de rutas y etiquetas usan `withAccountLock` (`tracks/lock.ts`): una transacción `read committed` que bloquea la fila de la cuenta y se puede repetir entera ante un interbloqueo.
- `updateProfile`, `saveAvatar` y `removeAvatar` son sentencias sueltas, sin transacción. `changePassword`, `updateAccount`, `assignTemporaryPassword` y `recoverAdmin` tienen la suya.
- El cuerpo de una importación lo lee `express.raw` dentro de `registerRoutes`. Un 413 se produce antes de llegar al `handler`, que por tanto no puede anotarlo.
- `importFile` recibe solo el contenido. No conoce el nombre del archivo ni quién lo envía.
- La app envía `User-Agent: TolochaTracks`, sin `Origin` ni nombre de archivo, y usa la misma cookie de sesión que la web. Al cambiar la actividad en el móvil, pide `reemplazar`.
- `destroyRoutes` (`tracks/trash.ts`) es el único código que borra rutas. `purgeExpired` borra una por transacción.
- `login` tarda lo mismo exista o no la cuenta (`verifyAbsentPassword`), y `acceso` prohíbe revelarlo.
- `retryDeadlock` reconoce el interbloqueo por el código del error, y `withoutData` lo sustituye: `withoutData` va siempre por fuera.

«Registro» es la tabla y la página de este cambio. «Registros técnicos» es lo que escribe `logger.ts`.

## Goals / Non-Goals

**Goals:**

- Que un cambio no pueda guardarse sin su entrada, ni al revés.
- Que los textos de una ruta eliminada se puedan borrar sin analizar cada tipo de entrada.
- Que anotar un acceso no abra una forma de averiguar qué cuentas existen.

**Non-Goals:**

- Un sistema general de eventos o de suscriptores: cada operación llama a una función.
- Reconstruir el estado de una ruta a partir de sus entradas.

## Decisions

### 1. Organización

```text
apps/api/src/
  activity/client.ts       petición -> origen, IP y navegador (puro)
  activity/changes.ts      antes y después -> lista de cambios (puro)
  activity/events.ts       tipos, sucesos y esquemas
  activity/record.ts       escribir una entrada dentro de una transacción
  activity/background.ts   entradas que no bloquean la operación
  activity/list.ts         consultar, vaciar y borrar las caducadas
  routes/activity.ts
apps/web/src/
  activity/sentences.ts    entrada -> frase en español (puro)
  activity/browser.ts      navegador declarado -> nombre corto (puro)
  components/activity/
  pages/ActivityPage.tsx
```

### 2. Datos

| Migración | Tabla |
|---|---|
| `0014_crear_registro` | `registro` |
| `0015_crear_registro_rutas` | `registro_rutas` |

`registro`, una fila por entrada:

| Columna | Tipo | Contenido |
|---|---|---|
| `id` | `integer unsigned`, autoincremental | |
| `cuenta_id` | `integer unsigned`, en cascada desde `cuentas` | |
| `fecha` | `datetime(3)` | |
| `tipo` | `varchar(20)` | `importacion`, `ruta`, `etiqueta`, `acceso`, `cuenta` o `descarga` |
| `suceso` | `varchar(40)` | ver la decisión 3 |
| `origen` | `varchar(20)` | `web`, `app`, `otro`, `administracion` o `sistema` |
| `error` | `boolean` | |
| `archivo` | `varchar(255) null` | nombre del archivo importado |
| `datos` | `longtext null` | JSON propio del suceso |
| `ip` | `varchar(45) null` | |
| `navegador` | `varchar(300) null` | |

Índices: `(cuenta_id, fecha, id)` para la lista y `(fecha)` para borrar las caducadas.

`registro_rutas`, una fila por ruta de una entrada:

| Columna | Tipo | Contenido |
|---|---|---|
| `entrada_id`, `posicion` | `integer unsigned`, clave primaria ambas | en cascada desde `registro` |
| `ruta_id` | `integer unsigned null` | clave hacia `rutas` con `on delete set null` |
| `inicio`, `actividad` | nulos si la ruta se rechazó sin ellos | copia del momento; es lo único que sobrevive |
| `resultado` | `varchar(20) null` | estado de la importación |
| `nombre` | `varchar(200) null` | copia del momento |
| `datos` | `longtext null` | JSON con `cambios`, `motivo` y `avisos` |

- **Los textos de una ruta están solo en `registro_rutas.nombre`, `registro_rutas.datos` y `registro.archivo`**, y en `registro.datos` de un lote de etiquetas. Así se pueden borrar sin conocer el suceso.
- El esquema no comprueba los valores de `tipo` y `suceso`: los valida TypeScript, y añadir uno no exige una migración.
- **Alternativa:** una sola tabla con las rutas dentro del JSON. Se descarta porque borrar los textos de una ruta obligaría a leer y reescribir todas las entradas de la cuenta.
- **Alternativa:** disparadores de MariaDB. Se descartan porque no conocen el origen, el archivo ni la operación.

### 3. Sucesos

| `tipo` | `suceso` | `registro.datos` | Se escribe |
|---|---|---|---|
| `importacion` | `importar`, `reemplazar`, `restaurar` | `{formato, motivo?}` | en la transacción; si falla entera, en segundo plano |
| `ruta` | `editada`, `papelera`, `restaurada`, `eliminada`, `papelera_vaciada` | | en la transacción |
| `ruta` | `caducada` | | en la transacción, origen `sistema` |
| `etiqueta` | `lote` | `{anadidas: [nombre], quitadas: [nombre]}` | en la transacción |
| `etiqueta` | `renombrada`, `unida`, `eliminada` | `{antes, despues?, rutas: número}` | en la transacción |
| `acceso` | `entrada`, `salida` | | en segundo plano |
| `acceso` | `rechazado` | `{motivo: CLAVE \| DESACTIVADA \| CADUCADA, espera?: true}` | en segundo plano, con `error` |
| `acceso` | `clave_cambiada`, `clave_temporal`, `clave_recuperada`, `desactivada`, `reactivada` | | en la transacción |
| `acceso` | `registro_vaciado` | | en la transacción |
| `cuenta` | `datos` | `{cambios}` | en la transacción |
| `cuenta` | `avatar`, `avatar_quitado` | | en la transacción |
| `descarga` | `gpx`, `json`, `original` | | en segundo plano |

- `cambios` es `[{campo, antes, despues}]`. `antes` y `despues` son un texto, una lista de textos o nulo. El cambio de notas es `{campo: "notas"}`, sin valores: `changes.ts` recibe solo si han cambiado, nunca su texto.
- `motivo` y `avisos` de una importación guardan `{codigo, mensaje}`, que es lo que ya devuelve la API y no contiene fragmentos del archivo.
- `error` es cierto si la operación falló o si se rechazó alguna ruta. Repetida y papelera no son errores.
- El correo y el rol que cambia un administrador van en `cuenta`/`datos`. Desactivar y reactivar tienen su propia entrada. Una petición que combine ambos crea dos.
- Al renombrar, `rutas` es el número de rutas con la etiqueta, incluidas las de la papelera.

### 4. Quién hace la petición

`clientOf(req)` devuelve `{origen, ip, navegador}`:

- **Origen:** `app` si `User-Agent` empieza por `TolochaTracks`; `web` si contiene `Mozilla/`; `otro` en los demás casos. No se usa `Origin`, porque un navegador no lo envía en las descargas.
- **IP:** `req.ip`, que ya respeta `TRUSTED_PROXIES`, sin el prefijo `::ffff:`.
- **Navegador:** el `User-Agent` sin caracteres de control y recortado a 300 caracteres.

Los servicios reciben un `Actor`, no la petición: `{origen, ip?, navegador?}`. Solo los sucesos `acceso` guardan la IP y el navegador, y lo decide `record.ts`, no quien llama. Con el origen `administracion` o `sistema` nunca se guardan.

Si un administrador cambia su propio correo, `updateAccount` usa el actor de su petición en lugar de `administracion`.

### 5. Escribir con el cambio

`record(trx, accountId, now, event)` inserta la entrada y sus rutas, en grupos de 500 filas. Exige la transacción de quien llama, así que un fallo lo deshace todo.

- **Importación:** `importFile` recibe además `{actor, archivo}` y anota al final de la transacción, con los `resultados`. `replace` y la restauración con archivo calculan los cambios entre la fila anterior y la nueva.
- **Edición:** `save` lee los valores anteriores con la cuenta bloqueada y los compara con los guardados. Sin diferencias no hay entrada.
- **Lote de etiquetas:** se leen las etiquetas de las rutas antes y después con `tagsOfRoutes`. Solo se anotan las rutas y los nombres que hayan cambiado.
- **Papelera:** `sendToTrash`, `restoreRoutes`, `destroyOne` y `emptyTrash`. `restoreRoutes` también la usa la importación, que no debe anotarla dos veces: la entrada la crea quien llama. Vaciar una papelera sin rutas no se anota.
- **Cuenta:** `updateProfile`, `saveAvatar` y `removeAvatar` pasan a `withAccountLock`. `saveAvatar` conserva su respuesta si la cuenta se elimina entretanto: con el bloqueo, eso es que la fila de la cuenta ya no existe.
- **Contraseña y administración:** dentro de la transacción que ya tienen. `recoverAdmin` anota `clave_recuperada` con el origen `sistema`.

Todas estas operaciones se envuelven con `withoutData` por fuera de `retryDeadlock` y después de traducir los errores que tienen respuesta propia, como `EMAIL_IN_USE`. El actor es siempre un argumento obligatorio: un valor por defecto atribuiría mal la entrada sin avisar.

### 6. Escribir sin bloquear

`createBackground({db, logger})` ofrece:

- `add(accountId, now, event)`: no devuelve una promesa. Escribe en su propia transacción, con `retryDeadlock`. Si falla, escribe en los registros técnicos solo la acción y el código, con `withoutData`.
- `drain()`: espera a lo pendiente. Lo usan la parada, antes de cerrar la base de datos, y los tests. La parada completa dura 9 segundos como máximo, porque Docker mata el proceso a los 10: una escritura que no termine en lo que quede de ese plazo se pierde.

`createApp` recibe el objeto y `start.ts` lo crea y lo vacía. La fecha de la entrada es la de la operación, no la de la escritura.

Las descargas llaman a `add` en el evento `finish` de la respuesta. Los accesos y los cierres de sesión, con `afterResponse`: en el evento `close` o, si la conexión ya se había cerrado, en ese momento. Con `finish`, quien cortase antes de recibir la respuesta probaría contraseñas sin dejar rastro. **Anotar después de responder es lo que evita el canal lateral:** la respuesta de un correo que existe sale en el mismo punto que la de uno que no. Una descarga interrumpida no emite `finish` y no se anota.

**Alternativa:** esperar a la escritura e ignorar su error. Se descarta porque el tiempo de respuesta revelaría si la cuenta existe.

Si una ruta se elimina definitivamente antes de escribir su descarga, la clave hacia `rutas` hace fallar la inserción. Se descarta la entrada: es preferible a volver a guardar el nombre.

### 7. Accesos

- `login` indica el resultado al llamador también cuando rechaza, con la cuenta si existe, mediante una función `onRejected(account, motivo)`. No cambian sus respuestas ni su orden.
- `AttemptLimiter.reserve` añade a la reserva permitida `reached(key)`: si este intento ha completado el límite de esa clave. La entrada lleva `espera: true` si se cumple para la clave del correo. La espera por IP no pertenece a ninguna cuenta y no se anota.
- Los intentos rechazados con 429 no llegan a buscar la cuenta, como hasta ahora, y no se anotan.
- `DELETE /sesion` busca la sesión antes de borrarla. Sin una válida no hay entrada.

### 8. Importaciones que fallan enteras

`RouteDefinition` privada admite `onError(error, identity, req)`. `registerRoutes` la llama ante cualquier error posterior a `guard`, también el del lector del cuerpo, y vuelve a lanzar el mismo error. Solo la usa `POST /importaciones`, que llama a `background.add` con el código y el mensaje del `AppError`. Un error inesperado se anota como `INTERNAL_ERROR`, con su mensaje genérico.

Para obtener el código de los errores del lector se exporta de `errors.ts` la conversión que hoy hace `errorHandler`.

No se guarda el identificador de la ruta que se pedía reemplazar o restaurar: podría ser de otra cuenta.

### 9. Nombre del archivo

Cabecera `X-Nombre-Archivo`, con el nombre codificado por `encodeURIComponent`: las cabeceras no admiten Unicode. La web lo recorta a 255 caracteres antes de codificarlo, así que ocupa unos 3 KB como máximo. La API lo descodifica, lo limpia con `cleanName` y lo recorta. Si no se puede descodificar o queda vacío, se ignora.

`RouteDefinition` admite `headers`, que se documenta en OpenAPI como parámetros `in: header`. No se valida con `parse`, para que un valor erróneo no impida importar.

**Alternativa:** un parámetro en la dirección. Se descarta porque quedaría en los registros del proxy.

### 10. Rutas eliminadas

`destroyRoutes` ejecuta, antes de borrar las filas de `rutas`:

1. Pone a nulo `archivo` en las entradas de tipo `importacion` que tengan alguna de esas rutas.
2. Pone a nulo `nombre` y `datos` en las filas de `registro_rutas` de esas rutas.
3. Pone a nulo `datos` en las entradas `etiqueta`/`lote` a las que no les quede ninguna ruta sin eliminar.

Después, la clave deja `ruta_id` nulo. `inicio`, `actividad` y `resultado` se conservan. La entrada de la eliminación se escribe tras el borrado, con esos dos datos y sin nombre, así que `destroyRoutes` devuelve las filas eliminadas.

Las actualizaciones filtran por `cuenta_id`, con la cuenta bloqueada.

### 11. Purga

- **Rutas caducadas:** `purgeExpired` sigue borrando una por transacción. Guarda por cuenta el identificador de la entrada de esta pasada: la primera ruta la crea y las siguientes añaden su fila. Si la entrada ya no existe, porque se ha vaciado el registro entretanto, crea otra.
- **`destroyExpired`**, dentro de una importación, crea su propia entrada en la misma transacción.
- **Entradas caducadas:** `purge.ts` llama después a `purgeActivity`, que borra por `fecha` en grupos de 1.000 hasta terminar o hasta que se pida parar. Los fallos de una y otra se tratan por separado.

La consulta oculta las entradas con `fecha <= now - 365 días`, estén borradas o no. El instante llega siempre de la función `now` inyectada.

### 12. Operaciones

Con acceso `account`:

| Operación | Entrada | Respuesta |
|---|---|---|
| `GET /registro` | `tipo`, `origen`, `desde`, `hasta`, `errores=true`, `cursor` | `{entradas, siguiente}` |
| `GET /registro/:id/rutas` | `cursor` (la posición) | `{rutas, siguiente}` |
| `DELETE /registro` | | 204 |

- Cada entrada es `{id, fecha, tipo, suceso, origen, error, archivo, ip, navegador, datos, numeroRutas, ruta}`. `ruta` es la única de la entrada, o nula si no tiene o tiene varias: evita una petición más en el caso habitual.
- Cada ruta es `{id, visible, inicio, actividad, nombre, resultado, cambios, motivo, avisos}`. `visible` es cierto si está en el historial, y la web solo enlaza esas.
- `fecha` e `id` descendentes con el `encodeCursor` de `tracks/list.ts`. Las fechas se convierten con `dayRange`.
- El recuento y la única ruta se obtienen con una consulta para toda la página, no una por entrada.
- Vaciar borra y anota en la misma transacción. Una entrada en segundo plano de una operación anterior puede aparecer después: se acepta.

### 13. Web

- Dirección `/registro`, privada. `UserMenu` añade «Registro» antes de «Configuración».
- Los filtros usan `withParams` y viven en la dirección, como en el historial. Un valor no válido se ignora.
- `sentences.ts` convierte cada `tipo` y `suceso` en una frase. Uno desconocido se muestra como «Actividad», para que la web no falle.
- `browser.ts` reduce el navegador a, por ejemplo, «Firefox en Linux». El texto completo está en el detalle.
- El detalle se despliega con un botón con `aria-expanded`. Un error se distingue con texto, no solo con el color.
- La consulta no se conserva en caché al salir de la página, porque cualquier acción la deja anticuada.
- `api()` admite cabeceras para que la importación envíe el nombre del archivo.

## Risks / Trade-offs

- [La IP y el navegador son datos personales y quedan en las copias de seguridad] → Se borran al año o al vaciar. La guía lo explica.
- [Vaciar borra el rastro de un acceso ajeno] → Decisión aceptada. Queda la entrada del vaciado.
- [Con `TRUSTED_PROXIES` mal configurado, todas las IP son la del proxy] → Se explica en la guía.
- [Alguien puede llenar el registro de una cuenta fallando la contraseña desde muchas direcciones] → El límite actual lo reduce a 5 entradas por IP cada 15 minutos, y caducan.
- [Una operación futura puede olvidar su entrada] → Un test recorre todas las operaciones publicadas que modifican datos y exige que figuren en una lista de anotadas o en otra de exentas.
- [Una transacción de importación escribe más filas] → Son filas pequeñas, insertadas en grupos. Las rutas de un GPX se guardan ya una a una.
- [Un corte brusco, o una parada que agote su plazo, pierde entradas en segundo plano] → Aceptado: solo afecta a accesos, descargas e importaciones fallidas.
- [Los nombres eliminados siguen en copias de seguridad anteriores] → Ya ocurre con las rutas, y la guía lo dice.

## Migration Plan

1. Hacer una copia de seguridad.
2. Actualizar la imagen. Al arrancar se crean las dos tablas, vacías. No hay variables nuevas.

**Vuelta atrás:** revertir dos veces con la imagen nueva. Se pierde el registro y nada más. La guía suma dos a los pasos actuales: 4 para la versión anterior a la configuración y las tarjetas y también para la anterior al panel, 9 para la anterior a la edición, 10 para la anterior al historial, 13 para la anterior a la importación y 15 para la 0.1.0.
