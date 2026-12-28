# Proposal

## Why

Lo que ocurre en una cuenta no deja rastro. El resultado de una importación se pierde al salir de la página y, si la ruta llega desde la app, no se ve nunca en la web. Tampoco se sabe después qué se editó, borró o purgó. Este cambio añade el «Registro», donde cada persona ve qué ha pasado con sus rutas y con su cuenta.

La app Android ya envía rutas a `POST /importaciones` desde su versión 0.14.0. `AGENTS.md` y `docs/hoja-de-ruta.md` todavía dicen que esa sincronización está fuera del alcance, y se corrigen aquí.

## What Changes

- Página «Registro» en el menú de usuario, con filtros por tipo, origen, fechas y «Solo errores», y un botón para vaciarla.
- Se anotan las importaciones, desde la web y desde la app, también las que fallan enteras.
- Se anotan los cambios en rutas y etiquetas, la papelera y su purga automática.
- Se anotan los accesos, los cambios de seguridad, las preferencias de la cuenta y las descargas.
- La web envía el nombre de cada archivo que importa.
- Las entradas se borran solas al cabo de un año.

## Decisiones acordadas

Tomadas con la persona responsable el 28/12/2026.

| Tema | Decisión |
|---|---|
| Quién lo ve | Cada cuenta, solo lo suyo. El administrador no ve el de nadie más. No es un registro técnico del servidor |
| Importación «automática» | Es la que llega por la API desde la app, frente a la de archivos de la web. No se construye ninguna forma nueva de importar |
| Qué se anota | Importaciones, rutas, etiquetas, accesos y seguridad, preferencias de la cuenta y descargas |
| Repetidas y reintentos | Se anota todo tal como llega, también las repetidas y los reemplazos fallidos |
| Detalle de los cambios | Valor anterior y nuevo de nombre, actividad y etiquetas. De las notas, solo que han cambiado |
| Operaciones en lote | Una entrada por operación, que se despliega con sus rutas. En la importación, una por archivo |
| Nombre del archivo | Lo envía la web en una cabecera, para que no quede en los registros del proxy. La app no cambia |
| Accesos | Guardan origen, dirección IP y navegador |
| Acciones del administrador | Aparecen en el registro de la cuenta afectada como hechas por «un administrador», sin decir quién ni desde dónde |
| Rutas eliminadas definitivamente | Solo quedan su fecha y su actividad. Sus entradas anteriores pierden el nombre, el nombre del archivo y los demás textos |
| Conservación | Un año, igual para todas las cuentas |
| Vaciar | La persona puede vaciarlo entero, con confirmación. Queda una entrada que lo dice. Se acepta que quien entre en una cuenta ajena pueda borrar así su rastro |
| Datos existentes | Empieza vacío: no se reconstruye nada anterior |
| Fallo al anotar | Un cambio y su entrada se guardan juntos o no se guarda ninguno. En accesos, descargas e importaciones fallidas, la operación sigue y el fallo queda en los registros del servidor |
| Dónde está | En el menú de usuario, junto a «Configuración» |
| Alcance | Un solo cambio, con las tareas por fases |

## Supuestos por revisar

Han surgido al preparar la propuesta. Aprobarla los confirma:

- **Origen:** se deduce de lo que declara cada petición. `TolochaTracks` es «App», un navegador es «Web» y lo demás es «Otro». Es orientativo, porque se puede falsificar. Lo que hace un administrador o el propio sistema tiene su propio origen.
- **IP y navegador:** solo en los accesos, en el cambio de contraseña y en el vaciado.
- **Sin cambios reales, sin entrada:** guardar una ruta igual que estaba o añadir una etiqueta que ya tenía no se anota.
- **Ediciones rechazadas:** no se anotan. Las importaciones fallidas sí.
- **Accesos fallidos:** se anotan solo si el correo es de una cuenta. Los intentos hechos durante la espera de 15 minutos no se anotan; la entrada del último fallo indica que empieza.
- **Sesiones que caducan solas y fallos al indicar la contraseña actual para cambiarla:** no se anotan.
- **Archivo compartido:** si se elimina definitivamente una de las rutas de un GPX, la entrada de su importación pierde el nombre del archivo, aunque queden otras.
- **Archivos que no dieron lugar a ninguna ruta:** conservan su nombre hasta que la entrada caduca o se vacía el registro, porque no están unidos a ninguna.
- **Etiquetas:** su nombre se conserva en las entradas aunque se elimine la etiqueta.
- **Un año** son 365 días de 24 horas desde la entrada.

## Capabilities

### New Capabilities

- `registro-actividad`: qué se anota de cada cuenta, con qué datos y durante cuánto tiempo, y cómo se consulta y se vacía.

### Modified Capabilities

- `aplicacion-web`: el menú de usuario incluye «Registro».

## Fuera de alcance

- Registro técnico del servidor en la web y cualquier vista del administrador sobre registros ajenos o sobre sus propias acciones de gestión.
- Carpetas vigiladas, tokens de API u otras formas nuevas de importar.
- Cambios en la app Android.
- Historial dentro del detalle de una ruta.
- Buscar por texto, exportar el registro y borrar entradas sueltas.
- Deshacer un cambio desde el registro o recuperar unas notas anteriores.
- Avisos, correos o alertas ante accesos sospechosos, y localizar una IP en el mapa.
- Elegir cuánto se conserva o qué se anota.
- Archivos que no llegan a la aplicación: los que la web descarta por superar 25 MB y los que rechaza un proxy.
- Reconstruir la actividad anterior a este cambio.

## Impact

- **Autenticación:** no cambia cómo se entra, pero el acceso, el cierre de sesión y el cambio de contraseña pasan a anotarse. **Aprobar esta propuesta incluye aprobarlo.**
- **Datos personales nuevos:** direcciones IP y navegadores, durante un año, también en las copias de seguridad. Se explica en la guía.
- **API:** tres operaciones nuevas (`GET /registro`, `GET /registro/:id/rutas` y `DELETE /registro`) y una cabecera opcional en `POST /importaciones`. Las respuestas actuales no cambian y la app sigue funcionando igual.
- **Datos:** dos migraciones, `0014` y `0015`, que solo crean tablas. **Revertirlas borra el registro.**
- **Servidor:** la tarea horaria de la papelera borra también las entradas caducadas.
- **Código:** `apps/api`, `apps/web`, `e2e` y `scripts/smoke.ts`.
- **Documentación:** `AGENTS.md`, `README.md`, `docs/instalacion.md` y `docs/hoja-de-ruta.md`.
- **Dependencias nuevas:** ninguna.
