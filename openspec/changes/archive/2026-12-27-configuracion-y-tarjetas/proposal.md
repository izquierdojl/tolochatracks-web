# Proposal

## Why

El historial solo se puede ver en lista o en calendario, y siempre se abre en la lista. Además, la cabecera reparte lo relativo a la persona entre varios enlaces, un nombre sin función y un botón. Este cambio añade una vista más visual, deja elegir con cuál se empieza y reúne lo personal en un menú de usuario con avatar y una página de «Configuración».

## What Changes

- Vista «Tarjetas» en el historial, junto a «Lista» y «Calendario».
- Vista por defecto del historial, elegida en «Configuración» y guardada en la cuenta.
- «Mi cuenta» pasa a llamarse «Configuración» y su dirección, de `/cuenta` a `/configuracion`.
- «Acerca de» sale de la navegación y pasa a ser una sección de «Configuración», con la versión instalada.
- Menú de usuario con «Configuración», «Cuentas» (solo administradores) y «Cerrar sesión». Sustituye al nombre, al botón y a esos enlaces de la navegación.
- Avatar propio, que cada persona puede poner, cambiar y quitar.

## Decisiones acordadas

Tomadas con la persona responsable el 27/12/2026.

| Tema | Decisión |
|---|---|
| Aspecto de «Tarjetas» | Cuadrícula de una columna en el móvil y dos o tres en pantallas anchas. Cada una muestra el trazado en grande, nombre, fecha, actividad, distancia, tiempo activo, desnivel positivo y etiquetas |
| Imagen de la tarjeta | La forma del recorrido que ya da la API. Sin mapa de fondo, para no enviar la zona de cada ruta a terceros |
| Funciones de «Tarjetas» | Las mismas que «Lista»: filtros, también por fechas, totales, grupos por meses, «Cargar más» y selección. Entre ambas se conservan los filtros, las rutas cargadas y la selección |
| «Lista» | No cambia |
| Vista por defecto | «Lista», «Tarjetas» o «Calendario» mensual. Se guarda en la cuenta y empieza en «Lista» |
| Cuándo se aplica | Solo si la dirección no indica vista. Las pestañas cambian la vista de esa visita, no el ajuste |
| Fechas con «Calendario» por defecto | No se aplican, pero siguen en la dirección y vuelven a actuar en «Lista» y «Tarjetas» |
| «Acerca de» | Sección de «Configuración». `/acerca` lleva allí con sesión y a la portada sin ella. La portada enlaza la documentación de la API |
| Menú de usuario | Se abre al pulsar el usuario; un solo clic no cierra la sesión. En el móvil se ve el avatar sin el nombre |
| Con la contraseña temporal pendiente | El menú solo ofrece «Cerrar sesión» |
| Tema | Sigue en la cabecera, porque también lo usa quien no ha entrado |
| Avatar | Foto propia. El navegador la recorta en cuadrado por el centro, la reduce a 256 × 256 y la envía en JPEG sin datos ocultos. El servidor solo acepta ese resultado |
| Sin avatar | Las iniciales, sobre un color del tema |
| Quién ve el avatar | Solo su dueño. Ni el administrador lo ve, ni aparece en «Cuentas» |
| Desactivar o eliminar la cuenta | Desactivarla conserva el avatar; eliminarla lo borra |
| Guardado | El avatar y la vista se guardan al elegirlos. Nombre y zona horaria, y contraseña, siguen con su botón |
| Fallos | Cada ajuste muestra su error y conserva el valor anterior. Una imagen que el navegador no puede leer, como algunos HEIC, se explica sin enviarla |
| Direcciones antiguas | `/cuenta` lleva a `/configuracion` |

## Supuestos por revisar

Han surgido al escribir la propuesta. Aprobarla los confirma:

- **Tamaños:** la web admite fotos de hasta 25 MB, como en la importación. El JPEG preparado no puede superar 128 KiB.
- **Transparencias y animaciones:** el fondo transparente pasa a blanco y de una animación solo se usa una imagen fija.
- **Quitar el avatar:** no pide confirmación, porque se puede volver a poner.
- **Desnivel sin altitud:** la tarjeta muestra 0 m, como los totales del historial. La API del listado no distingue ese caso.
- **Vista no válida en la dirección:** se ignora y se usa la configurada.
- **Datos ocultos:** algunos navegadores añaden metadatos propios al crear un JPEG. La web los quita antes de enviarlo; si no, el servidor rechazaría fotos correctas.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `aplicacion-web`: menú de usuario, página de «Configuración», «Acerca de» dentro de ella y direcciones antiguas.
- `historial-rutas`: vista de tarjetas, vista por defecto y selección también en tarjetas.
- `gestion-cuentas`: vista por defecto entre los datos propios, y avatar.

## Fuera de alcance

- Mapa de fondo en las tarjetas y fotos de las rutas.
- Cambiar «Lista», las rutas del día en el calendario, la papelera o el panel.
- Elegir los datos, el tamaño o el orden de las tarjetas.
- El calendario anual como vista por defecto.
- Recordar la última vista usada.
- Llevar a la cuenta el tema, el mapa o los parciales: siguen en el navegador.
- Encuadrar o girar la foto a mano, y elegir un avatar de una galería.
- Preparar imágenes en el servidor. Quien use la API directamente debe enviar el JPEG ya preparado.
- Mostrar avatares a otras personas, también al administrador.
- Cambiar el nombre de las direcciones de la API.

## Impact

- **API:** `PATCH /cuenta` admite `vistaRutas`; tres operaciones nuevas, `GET`, `PUT` y `DELETE /cuenta/avatar`. La cuenta propia añade `vistaRutas` y `avatarEn`; la respuesta de las operaciones de administración no cambia.
- **Datos:** dos migraciones reversibles, una columna en `cuentas` y una tabla de avatares. No modifican datos existentes. Revertirlas borra las preferencias de vista y los avatares.
- **Autenticación:** no cambia.
- **Código:** `apps/api`, `apps/web`, `e2e` y `scripts/smoke.ts`. Cambian los tests que usan «Mi cuenta», «Acerca de» o el botón «Cerrar sesión», porque cambia la spec.
- **Documentación:** `README.md`, `docs/instalacion.md` y `docs/hoja-de-ruta.md`.
- **Dependencias nuevas:** ninguna.
