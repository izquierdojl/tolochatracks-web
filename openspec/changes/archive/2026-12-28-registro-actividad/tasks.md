# Tasks

Cada test lleva en su nombre el del escenario que cubre. Antes de cerrar cada grupo: `npm run verify`; si toca la base de datos, `npm run test:integration`; si toca la interfaz, `npm run test:e2e`. Los recorridos, nombres, correos y direcciones IP de los tests son ficticios. Las decisiones numeradas son las de `design.md`.

## 1. Datos y base común

- [x] 1.1 Crear las migraciones `0014` y `0015` y sus tipos (decisión 2); comprobar en MariaDB la ida y vuelta, que con rutas ya guardadas el registro queda vacío («Registro inicial») y que borrar una ruta deja `ruta_id` nulo.
- [x] 1.2 Crear `activity/client.ts` y `activity/changes.ts` (decisiones 3 y 4); comprobar con tests unitarios los tres orígenes, IPv4 sobre IPv6, navegadores largos o ausentes, y que un cambio de notas nunca contiene su texto.
- [x] 1.3 Crear `activity/events.ts` y `activity/record.ts` (decisiones 3 y 5); comprobar en MariaDB una entrada sin rutas y otra con 1.200, y que la IP y el navegador solo se guardan en `acceso`.
- [x] 1.4 Crear `activity/background.ts` y conectarlo a `createApp`, al arranque y a la parada (decisión 6); comprobar «Parada con entradas pendientes» y que un fallo escribe en los registros técnicos solo la acción y el código.
- [x] 1.5 Actualizar en `docs/instalacion.md` la sección de actualización y todos los pasos de vuelta atrás con los números de `design.md`; comprobar que coinciden con las migraciones registradas.

## 2. Consulta y vaciado en la API

- [x] 2.1 Publicar `GET /registro` y `GET /registro/:id/rutas` (decisión 12); comprobar los cuatro escenarios de «Consultar el registro» y «Antes y después del año».
- [x] 2.2 Publicar `DELETE /registro`; comprobar los dos escenarios de «Vaciar el registro».
- [x] 2.3 Comprobar «Registro ajeno» en las tres operaciones, también con un administrador, y «Eliminar la cuenta con registro».

## 3. Importaciones

- [x] 3.1 Pasar el actor a `importFile` y anotar cada archivo en su transacción; comprobar los tres escenarios de «Registro de las importaciones», los dos de «Origen de una entrada» y que las respuestas no cambian.
- [x] 3.2 Admitir `X-Nombre-Archivo` y documentarla en OpenAPI (decisión 9); comprobar en la API los dos escenarios de «Nombre del archivo importado» y que el documento OpenAPI la incluye.
- [x] 3.3 Añadir `onError` a las operaciones privadas y anotar las importaciones que fallan enteras (decisión 8); comprobar los tres escenarios de «Importaciones fallidas».

## 4. Rutas y etiquetas

- [x] 4.1 Anotar la edición de una ruta; comprobar «Editar una ruta», «Guardar sin cambios» y «Edición rechazada».
- [x] 4.2 Anotar la papelera, la restauración, la eliminación y el vaciado; comprobar «Papelera y restauración» y «Operación en lote», y que restaurar con un archivo crea una sola entrada.
- [x] 4.3 Anotar el lote de etiquetas, el cambio de nombre, la unión y la eliminación; comprobar los dos escenarios de «Registro de las etiquetas».
- [x] 4.4 Borrar en `destroyRoutes` los textos de las rutas eliminadas (decisión 10); comprobar los tres escenarios de «Rutas eliminadas definitivamente en el registro», buscando los textos en todas las columnas de ambas tablas.
- [x] 4.5 Anotar las rutas purgadas, agrupadas por cuenta y pasada, y las que elimina una importación (decisión 11); comprobar los dos escenarios de «Purga automática en el registro» y el caso de un registro vaciado durante la pasada.
- [x] 4.6 Borrar las entradas caducadas en la tarea periódica; comprobar «Borrado de las caducadas» y «Fallo al borrar las caducadas».

## 5. Accesos, cuenta y descargas

- [x] 5.1 Anotar entradas, rechazos y salidas (decisión 7); comprobar los escenarios de «Registro de los accesos» salvo el cambio de contraseña, y los dos de «Accesos sin revelar cuentas», con una escritura retenida a propósito.
- [x] 5.2 Anotar el cambio de contraseña en su transacción; comprobar «Cambiar la contraseña».
- [x] 5.3 Pasar los datos propios y el avatar a una transacción y anotarlos; comprobar los dos escenarios de «Registro de la cuenta» y que los tests actuales de cuenta y avatar siguen pasando.
- [x] 5.4 Anotar las acciones del administrador y la recuperación desde el servidor; comprobar los cuatro escenarios de «Acciones de un administrador».
- [x] 5.5 Anotar las descargas al terminar; comprobar los dos escenarios de «Registro de las descargas» y que una interrumpida no se anota.
- [x] 5.6 Comprobar «Fallo al anotar un cambio», «Fallo al anotar un acceso» y «Registros técnicos», y añadir el test que clasifica como anotada o exenta cada operación publicada que modifica datos.

## 6. Web

- [x] 6.1 Enviar el nombre del archivo al importar, reemplazar y restaurar; comprobar en el navegador «Nombre con acentos».
- [x] 6.2 Crear `sentences.ts` y `browser.ts`; comprobar con tests unitarios una frase para cada suceso de `design.md`, uno desconocido y los navegadores habituales.
- [x] 6.3 Crear la página con su lista, su detalle y sus estados, y el enlace del menú; comprobar «Ver una importación de la app», «Desplegar un lote», «Ruta sin enlace», «Estados del registro» y «Enlace «Registro»».
- [x] 6.4 Añadir los filtros y el vaciado; comprobar «Filtrar y recargar» y «Vaciar desde la página».
- [x] 6.5 Comprobar «Registro accesible», revisar capturas en ambos temas a 360 y 1280 píxeles, y comprobar que el test de contraste cubre cualquier color nuevo.

## 7. Guías e integración

- [x] 7.1 Explicar en `docs/instalacion.md` qué guarda el registro, sus IP, su plazo, las copias de seguridad y el efecto de `TRUSTED_PROXIES`, y actualizar `README.md`; revisar que coincide con lo construido.
- [x] 7.2 Corregir en `AGENTS.md` y `docs/hoja-de-ruta.md` que la app ya envía rutas a la API desde su versión 0.14.0; comprobar que ningún documento vigente dice lo contrario.
- [x] 7.3 Ampliar `npm run smoke` para comprobar dentro de la imagen que una importación aparece en el registro; comprobar que termina bien.
- [x] 7.4 Comprobar que cada escenario de las specs tiene un test con su nombre y que `npm run verify`, `npm run test:integration` y `npm run test:e2e` terminan bien.

## Workflow follow-up

- Verificar el cambio con `/os-verify` y revisar el informe antes de archivar.
- Al archivar, añadir el cambio y sus decisiones a `docs/hoja-de-ruta.md`.
