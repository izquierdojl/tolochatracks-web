# Design

## Context

El motivo, las decisiones de producto y los supuestos están en `proposal.md`. Condicionan el diseño:

- Las escrituras de rutas y etiquetas usan `withAccountLock` (`tracks/lock.ts`), que bloquea la fila de la cuenta y puede repetirse entera. Toda escritura de accesorios lo usa también: las comprobaciones de unicidad y de límites siguen siendo ciertas al escribir.
- `tracks/scope.ts` es el único punto que empieza una consulta sobre `rutas`. `visibleRoutes` ya filtra por cuenta y excluye la papelera.
- `importFile` tiene dos caminos: `writer.insert` (ruta nueva) y `writer.replace` (reemplazo, prioridad del JSON y restauración con actualización).
- `editRoute` calcula las cifras fuera de la transacción y guarda en `save`.
- `avatarProblem` (`accounts/avatar-image.ts`) valida un JPEG sin decodificarlo, con medidas fijas de 256 × 256. En la web, `prepareAvatar` y `stripMetadata` preparan la imagen.
- MariaDB no tiene cargadas las zonas horarias: los días de la cuenta se calculan en Node con `localDate` y `dayRange` (`tracks/dates.ts`).
- El registro guarda los textos de las rutas en `registro_rutas.nombre` y `registro_rutas.datos`, y `eraseRouteTexts` (`tracks/trash.ts`) los borra al eliminar una ruta.
- Un test de `activity-access.test.ts` exige clasificar cada operación que modifica datos como anotada o exenta.

## Goals / Non-Goals

**Goals:**

- Que la app reciba los accesorios por defecto sin enviar nada nuevo.
- Que la API dé las cifras ya calculadas, para que la web y la futura app coincidan.
- Que se sepa qué asociaciones puso el sistema y cuáles la persona.

**Non-Goals:**

- Guardar las cifras de uso: se calculan en cada consulta.
- Un almacén de imágenes general. La foto de una ruta, si llega, se diseñará aparte.

## Decisions

### 1. Organización

```text
apps/api/src/
  images/jpeg.ts                validador común, extraído de avatar-image.ts (puro)
  accessories/names.ts          límites y limpieza de textos (puro)
  accessories/accessories.ts    alta, edición, retirada, eliminación
  accessories/defaults.ts       por defecto: conflictos y cuáles tocan a una ruta
  accessories/types.ts          tipos: crear, renombrar, unir, eliminar
  accessories/photo.ts
  accessories/usage.ts          cifras
  accessories/links.ts          asociar con rutas
  routes/accessories.ts
apps/web/src/
  accessories/queries.ts, price.ts, photo.ts, defaults.ts
  components/accessories/
  pages/AccessoriesPage.tsx, AccessoryPage.tsx, AccessoryTypesPage.tsx
```

`avatar-image.ts` pasa a llamar al validador común con sus medidas. Sus tests actuales no cambian: son la prueba de que la extracción es correcta.

### 2. Datos

Una tabla por migración, en este orden:

| Migración | Tabla | Columnas |
|---|---|---|
| `0016_crear_tipos_accesorio` | `tipos_accesorio` | `id`, `cuenta_id`, `nombre varchar(40)` con la intercalación `utf8mb4_uca1400_as_ci`, clave única `(cuenta_id, nombre)` |
| `0017_crear_accesorios` | `accesorios` | `id`, `cuenta_id`, `tipo_id null`, `modelo varchar(100)`, `descripcion text null`, `precio_centimos integer unsigned`, `adquirido date`, `retirado date null`, `creado_en datetime(3)` |
| `0018_crear_accesorios_actividades` | `accesorios_actividades` | `accesorio_id`, `actividad varchar(20)`, clave primaria ambas |
| `0019_crear_accesorios_fotos` | `accesorios_fotos` | `accesorio_id` clave primaria, `datos mediumblob`, `guardada_en datetime(3)` |
| `0020_crear_rutas_accesorios` | `rutas_accesorios` | `ruta_id`, `accesorio_id`, `automatico boolean`, clave primaria `(ruta_id, accesorio_id)`, índice por `accesorio_id` |

- Todas las claves hacia `cuentas`, `accesorios` y `rutas` borran en cascada. `accesorios.tipo_id` queda nulo al borrar su tipo.
- **Precio en céntimos enteros**, para no acumular errores de coma flotante. La API usa `precioCentimos`.
- **Fechas:** `adquirido` y `retirado` son días, no instantes. Se leen siempre con `date_format(columna, '%Y-%m-%d')` desde una única función, para que `mysql2` no las convierta en un instante. En la API son `AAAA-MM-DD`.
- **La foto va en su propia tabla**, como el avatar, para no leerla al listar.
- **`automatico`** es lo que permite ajustar los accesorios al cambiar la actividad. **Alternativa:** deducirlo comparando con los valores por defecto. Se descarta porque esos valores cambian con el tiempo.
- La unicidad de un tipo por actividad no se expresa en el esquema, porque depende de otra tabla: se comprueba con la cuenta bloqueada.

### 3. Operaciones

Todas con acceso `account`. Un identificador ajeno responde 404 `NOT_FOUND`, igual que uno inexistente.

| Operación | Entrada | Respuesta |
|---|---|---|
| `GET /accesorios` | | `{accesorios}`: primero los que están en uso y después los retirados; cada grupo por modelo e `id` |
| `POST /accesorios` | `modelo`, `precioCentimos`, `adquirido`, `descripcion?`, `tipo?`, `actividades?`, `sustituir?` | 201 y el accesorio |
| `GET /accesorios/:id` | | el accesorio |
| `PATCH /accesorios/:id` | cualquiera de los anteriores | el accesorio |
| `DELETE /accesorios/:id` | | 204 |
| `PUT /accesorios/:id/retirada` | `fecha` | el accesorio |
| `DELETE /accesorios/:id/retirada` | | el accesorio |
| `GET`, `PUT`, `DELETE /accesorios/:id/foto` | JPEG en `PUT` | la imagen; el accesorio; 204 |
| `GET /accesorios/:id/rutas-anteriores` | `desde`, `actividad` (una o repetida) | `{rutas}`: cuántas se añadirían |
| `POST /accesorios/:id/rutas-anteriores` | `desde`, `actividades` | `{rutas}`: cuántas se han añadido |
| `GET /tipos-accesorio` | | `{tipos: [{id, nombre, accesorios}]}` |
| `PATCH /tipos-accesorio/:id` | `nombre`, `unir?` | el tipo que queda |
| `DELETE /tipos-accesorio/:id` | | 204 |
| `POST /rutas/accesorios` | `rutas`, `anadir?`, `quitar?` | 204 |

- Un accesorio es `{id, modelo, descripcion, precioCentimos, adquirido, retirado, tipo: {id, nombre} | null, actividades, fotoEn, rutas, uso}`. `rutas` es el número de rutas asociadas, incluidas las de la papelera: es el que muestra el diálogo de eliminación. `uso` solo cuenta las del historial.
- `uso` es `{salidas, distanciaMetros, tiempoActivoSegundos, costePorSalidaCentimos, costePorKmCentimos}`. Los costes no se redondean y son nulos si el divisor es 0.
- `tipo` es un nombre, como las etiquetas: se busca y, si no existe, se crea. `null` o vacío lo quita.
- Las respuestas de rutas incluyen `accesorios: [{id, modelo, automatico}]`, por modelo e `id`.
- Los tipos van en `/tipos-accesorio` y no en `/accesorios/tipos`, para no depender del orden de registro frente a `/accesorios/:id`.
- La lista no se pagina: el máximo es de 200.

Errores propios, además de `VALIDATION_ERROR`:

| Código | Estado | Cuándo |
|---|---|---|
| `DEFAULT_IN_USE` | 409 | otro accesorio del mismo tipo ya es por defecto en alguna de esas actividades y no se envió `sustituir: true`. `details` nombra el accesorio y la actividad |
| `ACCESSORY_RETIRED` | 409 | se marca por defecto uno retirado, o se añade a una ruta posterior a su retirada |
| `TOO_MANY_ACCESSORIES` | 409 | la cuenta ya tiene 200 |
| `TYPE_EXISTS` | 409 | se renombra un tipo con el nombre de otro sin `unir: true` |
| `INVALID_PHOTO` | 400 | no es un JPEG admitido |
| `ROUTES_UNAVAILABLE` | 409 | el existente, en el lote |

### 4. Por defecto

- El conflicto se comprueba al guardar si cambian el tipo o las actividades. Solo cuentan los accesorios no retirados del mismo tipo.
- Con `sustituir: true` se quitan al otro solo las actividades en conflicto. Las rutas que ya lo tienen no cambian.
- **Unir tipos** puede juntar dos por defecto en la misma actividad. Lo conserva el accesorio del tipo que queda, y se quita al del tipo que desaparece. El diálogo de unión lo advierte.
- Eliminar un tipo deja sus accesorios sin tipo y conserva sus actividades.
- Retirar borra las filas de `accesorios_actividades`. Así, reactivar nunca crea un conflicto.

`defaultsFor(trx, accountId, actividad, inicio)` devuelve los accesorios que tocan a una ruta: no retirados, con esa actividad y con `adquirido` igual o anterior al día de la ruta. Lee la zona horaria de la fila de `cuentas`, que ya está bloqueada, para no añadir parámetros a la importación.

### 5. Asociar con rutas

| Origen | `automatico` |
|---|---|
| Importar una ruta nueva (`writer.insert`) | cierto |
| Corregir la actividad | cierto para los que se añaden |
| Editar la ruta, lote o rutas anteriores | falso |

- **`writer.replace` y las restauraciones no tocan `rutas_accesorios`.** La fila de la ruta es la misma, así que las asociaciones se conservan sin código.
- **Corregir la actividad sin enviar `accesorios`** (`save`, con la cuenta bloqueada): se borran las filas automáticas y se insertan las de `defaultsFor` que no estén ya puestas a mano. Guardar la misma actividad no ajusta nada.
- **Enviar `accesorios`**: es la lista completa de identificadores que debe quedar. Las que ya estaban conservan su marca y las nuevas son manuales.
- **Enviar ambos:** manda la lista. Una fila que ya era manual sigue siéndolo; de las demás, son automáticas las que estén en `defaultsFor` de la nueva actividad, y manuales las otras.
- Enviar la actividad que la ruta ya tenía junto con la lista equivale a enviar solo la lista.
- Volver a añadir en un lote uno que ya estaba no cambia su marca.
- Un lote con el mismo accesorio en `anadir` y en `quitar` se rechaza con 400 `VALIDATION_ERROR`. El diálogo de la web no permite elegirlo en ambos.
- **Rutas anteriores:** un único `insert ... select` desde `visibleRoutes`, con el día inicial convertido por `dayRange` y, si está retirado, hasta el final del día de su retirada. No tiene el límite de 100, porque no recibe identificadores. El recuento y la inserción comparten la misma consulta.
- Al asociar un accesorio retirado, el día de cada ruta debe ser igual o anterior a `retirado`. Solo se comprueba en las filas nuevas, para que guardar una ruta que ya lo tenía no falle.

### 6. Cifras

`usage.ts` agrupa en MariaDB las rutas visibles de la cuenta por accesorio: cuenta las salidas y suma `distancia` y `tiempo_activo_ms`. Los costes se calculan en Node. No interviene la zona horaria.

### 7. Foto

- `images/jpeg.ts` recibe una función que juzga el ancho y el alto. Para la foto, ambos entre 1 y 1.024.
- `rawBody` con límite de 512 KiB. Más grande responde 413, como el avatar.
- La web reduce sin recortar ni ampliar, con fondo blanco en las transparencias, y pasa por `stripMetadata`. Si supera 512 KiB, repite con menos calidad (0,85, 0,7 y 0,5) y, si no basta, a 768 píxeles.
- La foto se guarda después de la ficha, en otra petición. Si falla al dar de alta, la ficha queda creada y se avisa: la ficha es válida sin foto.
- **Pegar:** el formulario atiende al evento `paste` y usa el primer archivo de imagen. Si el portapapeles solo trae texto o una dirección, se explica cómo copiar la imagen y no se descarga nada. Donde existe `navigator.clipboard.read` se ofrece además un botón «Pegar», necesario en el móvil.
- **Enlace de búsqueda:** `https://duckduckgo.com/?iax=images&ia=images&q=<modelo>`, con `target="_blank"` y `rel="noopener noreferrer"`. Es un enlace normal: la página no pide nada hasta que se pulsa. Un texto junto a él dice quién recibe el modelo.
- `<img>` con `loading="lazy"` y `?v=<fotoEn>`, como el avatar. Las respuestas privadas no se guardan en caché.

### 8. Registro

Tipo nuevo `accesorio`. No requiere migración: `registro.tipo` es `varchar(20)`.

| `suceso` | `registro.datos` |
|---|---|
| `creado` | `{modelo, sustituidos}` |
| `editado` | `{modelo, cambios, sustituidos}` |
| `retirado` | `{modelo, fecha}` |
| `reactivado`, `foto`, `foto_quitada` | `{modelo}` |
| `eliminado` | `{modelo, rutas: número}` |
| `lote` | `{anadidos: [modelo], quitados: [modelo]}`, con las rutas que han cambiado |
| `tipo_renombrado`, `tipo_unido`, `tipo_eliminado` | `{antes, despues?, accesorios: número}` |

- `lote` lo usan `POST /rutas/accesorios` y las rutas anteriores. Sin rutas cambiadas no hay entrada.
- `sustituidos` son los modelos que han dejado de ser por defecto.
- **El precio y la descripción solo se anotan como cambiados**, sin valores: `{campo: "precio"}` y `{campo: "descripcion"}`. `changeSchema` y `Change` amplían la forma que hoy solo admite `notas`.
- En la edición de una ruta, el cambio es `{campo: "accesorios", antes, despues}` con los modelos. Se decide si hay cambio comparando identificadores, porque dos accesorios pueden tener el mismo modelo.
- Los ajustes por corregir la actividad se incluyen en la entrada `ruta`/`editada`.
- `eraseRouteTexts` trata `accesorio`/`lote` como hoy `etiqueta`/`lote`.
- Todas las operaciones nuevas que modifican datos se añaden a la lista de anotadas del test existente, y se envuelven con `withoutData`.

### 9. Web

- Direcciones privadas `/accesorios`, `/accesorios/nuevo`, `/accesorios/tipos` y `/accesorios/:id`. La navegación añade «Accesorios» después de «Rutas».
- La lista muestra foto, modelo, tipo, actividades por defecto y las cinco cifras, precedidas de la fecha de adquisición. «Retirados» es un apartado propio, con texto y no solo con color.
- La ficha muestra lo mismo y permite editar, cambiar la foto, retirar o reactivar, añadir a rutas anteriores y eliminar.
- `price.ts` admite «129,95» y «129.95», con dos decimales como máximo, y muestra los importes con `Intl.NumberFormat("es-ES", {style: "currency", currency: "EUR"})`.
- En `EditForm`, al cambiar la actividad se recalcula la selección con `accessories/defaults.ts`, con la misma regla que la API, y se avisa de qué se ha quitado y añadido respecto a lo que la ruta tenía al abrir el formulario. Como la lista queda a la vista, lo que se guarda es lo que se ve. Si la persona no la toca, se envía solo la actividad y ajusta el servidor. Al volver a la actividad inicial sin haber tocado la lista, se recupera la selección inicial.
- `SelectionBar` añade «Accesorios», con un diálogo como el de las etiquetas: añadir de entre los que están en uso y quitar los presentes en la selección.
- `useRefresh` invalida también `accessories` y `accessory-types`, porque las cifras cambian al importar, editar o borrar rutas. La página de importación lo usa si no lo hace ya.
- Sin accesorios, el detalle y el diálogo del lote explican dónde crearlos.

## Risks / Trade-offs

- [Añadir a muchas rutas anteriores por error no se deshace de una vez] → Se muestra el número antes de confirmar. Se puede corregir por lotes de 100 o eliminando el accesorio y creándolo de nuevo.
- [El recuento y la adición son dos peticiones y las rutas pueden cambiar entre ellas] → La respuesta y el aviso final dan el número real.
- [Un accesorio marcado por defecto que no se llevó suma kilómetros] → Se ve en el detalle de la ruta y se quita ahí.
- [Las cifras se calculan en cada consulta] → Un test las mide con 10.000 rutas y 3 accesorios en cada una, y exige menos de 1 segundo.
- [La regla de los accesorios por defecto existe en la API y en la web] → La de la web solo prepara el formulario. Los mismos casos de prueba se aplican a ambas.
- [Una foto copiada de internet puede tener derechos de autor] → Solo la ve su dueña. La guía lo menciona.
- [Las fotos aumentan la copia de seguridad] → 200 × 512 KiB por cuenta como máximo.

## Migration Plan

1. Hacer una copia de seguridad.
2. Actualizar la imagen. Al arrancar se crean cinco tablas vacías. No hay variables nuevas.

**Vuelta atrás:** revertir cinco veces con la imagen nueva. Se pierden los accesorios, sus fotos y sus asociaciones; las rutas no cambian. Las entradas `accesorio` del registro permanecen, y la versión anterior las muestra con el texto genérico «Actividad».

La guía suma cinco a los pasos actuales:

| Versión anterior a | Antes | Ahora |
|---|---|---|
| accesorios | | 5 |
| registro de actividad | 2 | 7 |
| configuración y tarjetas; panel | 4 | 9 |
| edición y papelera | 9 | 14 |
| historial | 10 | 15 |
| importación | 13 | 18 |
| 0.1.0 | 15 | 20 |
