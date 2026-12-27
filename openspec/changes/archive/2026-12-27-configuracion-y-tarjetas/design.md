# Design

## Context

El motivo, las decisiones de producto, los supuestos y lo que queda fuera están en `proposal.md`. Lo que condiciona el diseño, comprobado en el código el 27/12/2026:

- `RouteList` (`components/tracks/RouteList.tsx`) dibuja la lista, los grupos por mes, «Cargar más» y la selección mediante `picker`. También lo usa `CalendarView` para las rutas de un día.
- `ListView` (`pages/TracksPage.tsx`) guarda la selección en su estado y la vacía solo si cambian los filtros que se piden a la API.
- La vista va en `vista`. Hoy solo existen `calendario` y `anual`; cualquier otro valor es la lista. `CalendarTabs` y `YearView` ya escriben siempre la vista.
- El listado ya devuelve `desnivelPositivoMetros`. `miniatura` es una lista de puntos relativos, sin coordenadas.
- `listedAccountSchema` y `listedView` (`accounts/model.ts`) extienden los de la cuenta propia: un campo nuevo en esta llegaría al administrador. En la web, `ListedAccount` extiende `Account` del mismo modo.
- `findSession` lee la cuenta entera en cada petición privada, así que la imagen no debe estar en `cuentas`.
- `rawBody` (`routes/define.ts`) lee un cuerpo binario con límite, después de comprobar la identidad. `api()` envía un `Blob` tal cual.
- `fetchHealth` descarta la versión que devuelve `/health`.
- Un test de `migrations.test.ts` revierte «las cinco últimas» migraciones reales: al añadir otras deja de probar lo que dice.
- `signIn` (`e2e/tests/accounts.ts`) espera el botón «Cerrar sesión» visible, y lo usan casi todos los tests de navegador.

## Goals / Non-Goals

**Goals:**

- Que lista y tarjetas compartan consulta, selección y estados, y solo cambie el dibujo.
- Que el servidor compruebe el avatar sin decodificar imágenes.
- Que ningún dato nuevo llegue al administrador por herencia de tipos.

**Non-Goals:**

- Un sistema general de preferencias o de archivos por cuenta.
- Un componente genérico de menús.

## Decisions

### 1. Organización

```text
apps/api/src/
  db/migrations/0012_anadir_vista_rutas.ts
  db/migrations/0013_crear_avatares.ts
  accounts/avatar.ts        guardar, leer y quitar
  accounts/avatar-image.ts  comprobación del JPEG (pura)
  accounts/model.ts         cuenta propia y cuenta listada, separadas
  routes/account.ts         vista y operaciones del avatar
apps/web/src/
  pages/SettingsPage.tsx    sustituye a AccountPage.tsx
  components/UserMenu.tsx
  components/Avatar.tsx     imagen o iniciales
  components/settings/      avatar, vista por defecto y «Acerca de»
  account/avatar.ts         prepara la foto
  account/jpeg.ts           quita los metadatos (pura)
  account/initials.ts       (pura)
  tracks/views.ts           vista a partir de la dirección y la cuenta (pura)
```

`AccountPage.tsx` y `AboutPage.tsx` desaparecen.

### 2. Datos

Dos migraciones, con un cambio de esquema cada una:

| Migración | `up` | `down` |
|---|---|---|
| `0012_anadir_vista_rutas` | `cuentas.vista_rutas varchar(20) not null default 'lista'` | Quita la columna |
| `0013_crear_avatares` | Tabla `avatares`: `cuenta_id` (clave primaria y ajena a `cuentas`, con borrado en cascada), `datos mediumblob`, `guardado_en datetime(3)` | Borra la tabla |

- El valor por defecto cubre las cuentas existentes y las altas, sin una migración de datos.
- **Alternativa:** reutilizar `archivos` y `archivos_partes`. Se descarta: están pensados para rutas de muchos megas y obligarían a cambiar sus tipos y su limpieza.
- **Alternativa:** guardar el avatar en un volumen. Se descarta porque quedaría fuera de la copia de seguridad documentada.

### 3. API

| Operación | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `PATCH /cuenta` | `account` | Añade `vistaRutas`: `lista`, `tarjetas` o `calendario` | `{cuenta}` |
| `GET /cuenta/avatar` | `account` | — | `image/jpeg`, o 404 `NOT_FOUND` |
| `PUT /cuenta/avatar` | `account` | El JPEG, con `rawBody` de 128 KiB | `{cuenta}` |
| `DELETE /cuenta/avatar` | `account` | — | `{cuenta}`, aunque no hubiera avatar |

- La cuenta propia añade `vistaRutas` y `avatarEn`, el instante en que se guardó el avatar o nulo. Aparecen en `GET` y `POST /sesion` y en las operaciones de la tabla.
- `avatarEn` se lee con una consulta aparte, solo en esas operaciones, para no añadir una unión a `findSession`.
- `ownAccountSchema` y `listedAccountSchema` pasan a extender una base común con los campos de hoy, y lo mismo sus funciones y los tipos de la web. Los campos nuevos van solo en la propia. Un test compara las claves exactas de las respuestas de administración.
- Guardar es una única sentencia de inserción o actualización por clave, así que dos envíos simultáneos dejan uno de los dos completo.
- Si la cuenta se elimina durante el envío, el error de clave ajena se responde como 401, igual que `updateProfile`.
- Los errores de la base de datos pasan por `withoutData`, para que la imagen no llegue al registro.
- La imagen se sirve con `X-Content-Type-Options: nosniff`. `Cache-Control: no-store` ya lo pone el contrato común.

### 4. Comprobación del JPEG en el servidor

`avatar-image.ts` recorre los segmentos del archivo sin decodificar los píxeles:

- Empieza por `SOI` y termina exactamente en `EOI`, sin nada detrás.
- Solo admite `APP0`, `DQT`, `SOF0`, `SOF1`, `SOF2`, `DHT`, `DRI`, `SOS` y los marcadores de reinicio. Cualquier otro `APPn` o un comentario se rechaza.
- `APP0` debe ser `JFIF`, sin miniatura incrustada y con su longitud mínima de 16 bytes.
- Hay un único `SOF`, de 256 × 256 y con 1 o 3 componentes, y al menos un `SOS`.
- Las longitudes de los segmentos no pueden salirse del archivo.

Los fallos se responden con `400 INVALID_AVATAR` y un motivo que distingue formato, medidas y datos ocultos. Superar el límite ya da `413 PAYLOAD_TOO_LARGE`.

**Alternativa:** `sharp`. Se descarta con la persona responsable: es una dependencia nativa nueva y procesaría en el servidor archivos no fiables. A cambio, un JPEG con la estructura correcta y los píxeles dañados se acepta; solo lo ve su dueño, y la web muestra las iniciales si no carga.

### 5. Preparación de la foto en el navegador

1. Rechazar lo que supere 25 MB.
2. `createImageBitmap(archivo, { imageOrientation: "from-image" })`. Si falla, es una imagen ilegible.
3. Dibujar el cuadrado central en un `canvas` de 256 × 256, sobre fondo blanco.
4. `toBlob` como `image/jpeg` con calidad 0,85.
5. Quitar los segmentos `APP1` a `APP15` y los comentarios.

El último paso es necesario: el codificador del navegador puede añadir un perfil de color o un EXIF propio, que el servidor rechazaría. El original nunca se envía ni se guarda.

El control es un `<input type="file" accept="image/*">` con un botón visible. Se vacía tras cada elección, para poder repetir el mismo archivo. Mientras se prepara o se envía, los botones usan `aria-disabled` y conservan el foco.

### 6. Avatar en pantalla

- `Avatar` usa `/api/v1/cuenta/avatar?v=<avatarEn>`: la dirección cambia con cada foto y la imagen se actualiza sin recargar. Con `onError` pasa a las iniciales.
- Con la contraseña temporal pendiente no se pide la imagen, porque la API respondería 403.
- Las iniciales son la primera letra de las dos primeras palabras, en mayúsculas y separadas con `Intl.Segmenter`, para no partir un emoji. Con una sola palabra es una letra. Usan `bg-brand` y `text-on-brand`, una combinación que ya mide el test de contraste.
- La imagen lleva texto alternativo vacío: el nombre lo da el control que la contiene.

### 7. Menú de usuario

Un botón con `aria-expanded` y `aria-controls` que muestra un panel con una lista de enlaces y el botón «Cerrar sesión».

- Su nombre accesible es «Menú de usuario: Ana», también en el móvil, donde el nombre no se ve.
- Se recorre con el tabulador. Se cierra con Escape, al pulsar fuera, cuando el foco sale y al cambiar de página. Solo Escape devuelve el foco al botón.
- El panel se alinea a la derecha y no supera el ancho de la pantalla; nombre y correo largos se parten.
- El cierre de sesión y su aviso de error se quedan en `Layout`. Tras un fallo se puede repetir desde el menú.
- **Alternativa:** los papeles `menu` y `menuitem` de ARIA. Se descartan porque obligan a manejar las flechas y están pensados para aplicaciones, no para enlaces de navegación.

La navegación principal queda en «Inicio», «Rutas» e «Importar» con sesión, y solo «Inicio» sin ella.

### 8. Configuración

Secciones, en este orden: «Perfil» (avatar, correo, nombre y zona horaria), «Rutas» (vista por defecto), «Contraseña» y «Acerca de».

- La vista usa `Choice`, con tres opciones. Al fallar se vuelve a marcar la guardada: `Choice` recuerda la pulsada mientras no cambie `value`, así que hay que poder devolverla a su sitio, por ejemplo cambiando su `key` tras el error.
- Las tres mutaciones que devuelven la cuenta comparten el mismo `scope` de TanStack Query. Así se envían de una en una y una respuesta antigua no pisa a otra más nueva.
- `ProfileForm` conserva su estado local, así que guardar el avatar o la vista no toca lo que se está escribiendo.
- `fetchHealth` pasa a devolver la versión, que muestra «Acerca de». Los usos actuales de `useHealth` solo miran si la consulta va bien.

### 9. Direcciones

| Dirección | Con sesión | Sin sesión |
|---|---|---|
| `/configuracion` | La página | Pide entrar y vuelve |
| `/cuenta` | `/configuracion` | Pide entrar y vuelve a `/configuracion` |
| `/acerca` | `/configuracion#acerca` | `/` |

Las redirecciones sustituyen la entrada del historial del navegador. React Router no se desplaza solo hasta un ancla: `SettingsPage` lleva la vista y el foco al título de la sección cuando la dirección contiene `#acerca`. Mientras se comprueba la sesión, `/acerca` muestra la carga; si no se puede comprobar, va a la portada, que ya explica ese fallo.

### 10. Vistas del historial

`views.ts` decide la vista con una función pura: el valor de `vista` si es `lista`, `tarjetas`, `calendario` o `anual`; si no, `account.vistaRutas`.

- Las tres pestañas escriben siempre su vista, también `vista=lista`. «Calendario» sigue llevando a `anual` si es lo que se está viendo.
- Los enlaces que hoy van a `/rutas` sin vista (navegación, detalle, etiquetas, papelera y tras borrar una ruta) no cambian: abren la configurada. El aviso de «enviada a la papelera» está por encima de la vista y se ve en todas.
- `ListView` recibe la presentación, `lista` o `tarjetas`, y se mantiene montado al cambiar entre ambas. Por eso conserva la selección. Las rutas cargadas las conserva la caché de la consulta, que no depende de la vista.
- `RouteList` recibe la misma presentación, con `lista` por defecto, y solo cambia el contenedor y el contenido de cada ruta. El calendario y sus rutas del día no la indican.
- Las tarjetas usan una cuadrícula de una columna, dos desde `sm` y tres desde `lg`. `Thumbnail` admite un tamaño grande, con la misma forma y colores.
- Cada tarjeta es un único enlace o, al seleccionar, una única etiqueta con su casilla, como en la lista. Las cifras llevan su nombre para el lector de pantalla.

### 11. Pruebas

- Las funciones puras (JPEG en ambos lados, iniciales y vista) se prueban sin navegador ni base de datos. Los JPEG de prueba se generan o se construyen por segmentos; las coordenadas EXIF son inventadas.
- La foto girada y la foto con ubicación se prueban con Playwright, que lee el cuerpo enviado.
- La copia de seguridad se comprueba en `npm run smoke`, con un avatar en la instalación de origen.
- Los tests que usan «Mi cuenta», `/acerca` o el botón «Cerrar sesión» cambian porque cambia la spec, no para que pasen. `signIn` pasa a esperar el menú de usuario.
- El test de migraciones que revierte cinco pasa a fijar su última migración por nombre, para no depender de cuántas haya.

## Risks / Trade-offs

- [Un navegador añade al JPEG un segmento que el servidor no admite] → La web los quita antes de enviar. La comprobación completa se prueba con Chromium; Safari y Firefox hay que revisarlos a mano.
- [Una foto HEIC no se puede leer en muchos navegadores] → Mensaje claro que propone usar JPEG o PNG.
- [Cada carga de la web pide el avatar, por `no-store`] → Son unas decenas de KB y solo si hay avatar.
- [«Cerrar sesión» y «Cuentas» quedan a un clic más] → Decisión de producto, a cambio de una cabecera más limpia.
- [Con «Calendario» por defecto, un enlace antiguo con fechas no las aplica] → Aceptado; se conservan en la dirección.
- [Los grupos por mes dejan huecos en la cuadrícula] → Aceptado, porque ayudan a situarse.

## Migration Plan

1. Actualizar la imagen: las dos migraciones se aplican solas al arrancar y no tocan los datos existentes.
2. Para volver atrás hay que ejecutar dos veces el comando de reversión con la imagen nueva y arrancar después la anterior. Se pierden los avatares y las vistas elegidas.
3. `docs/instalacion.md` cuenta las reversiones hasta cada versión antigua. Todas suman dos: panel de estadísticas de 0 a 2, edición y papelera de 5 a 7, historial de 6 a 8, importación de 9 a 11 y `0.1.0` de 11 a 13.
