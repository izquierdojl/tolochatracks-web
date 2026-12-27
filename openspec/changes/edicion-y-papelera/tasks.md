# Tasks

Cada test lleva en su nombre el del escenario que cubre. Antes de cerrar cada grupo: `npm run verify`; si toca la base de datos, `npm run test:integration`; si toca la interfaz, `npm run test:e2e`. Los recorridos y textos de los tests son ficticios.

## 1. Datos y base común

- [ ] 1.1 Crear las migraciones `0007` a `0011` y sus tipos; comprobar en MariaDB la ida y vuelta con rutas ya guardadas, que quedan sin corregir y fuera de la papelera, y que la clave de `etiquetas` iguala mayúsculas y distingue acentos.
- [ ] 1.2 Actualizar en `docs/instalacion.md` la sección de actualización y los pasos de vuelta atrás (5, 6, 9 y 11), con el efecto sobre notas, etiquetas y papelera, y cambiar en `docs/desarrollo.md` el ejemplo de migración, que usa el nombre `crear_etiquetas`; comprobar que los números coinciden con las migraciones registradas.
- [ ] 1.3 Extraer `withAccountLock` y `withoutData` de la importación y usarlos en ella; comprobar que los tests de importación siguen pasando sin cambios.
- [ ] 1.4 Crear `tracks/scope.ts` y hacer que listado, totales, calendario, cifras, trazado y descargas partan de él; comprobar que los tests existentes pasan y añadir el que recorre todas las operaciones con `/rutas/:id` y espera 404 para una ruta de la papelera («Operaciones sobre una ruta borrada»).
- [ ] 1.5 Crear la normalización y los límites de nombre, notas y etiquetas; comprobar con tests unitarios espacios, caracteres de control, saltos de línea, NFC, emojis y longitudes.

## 2. Edición en la API

- [ ] 2.1 Publicar `PATCH /rutas/:id` para nombre y notas, y añadir `notas` y `etiquetas` a `GET /rutas/:id/estadisticas`; comprobar los seis escenarios de «Editar los datos de una ruta».
- [ ] 2.2 Añadir el cambio de actividad con el recálculo fuera de la transacción; comprobar los cuatro escenarios de «Corregir la actividad», comparando todas las cifras con las de una importación con esa actividad.
- [ ] 2.3 Comprobar los dos escenarios de «Privacidad de la edición», con un fallo de la base de datos cuyo mensaje incluya las notas.

## 3. Etiquetas en la API

- [ ] 3.1 Asignar etiquetas desde `PATCH /rutas/:id` y devolverlas en `GET /rutas`; comprobar los cuatro escenarios de «Etiquetas de la cuenta», los dos de «Límites de las etiquetas» y «Etiquetas en el listado».
- [ ] 3.2 Publicar `POST /rutas/etiquetas`; comprobar los cuatro escenarios de «Etiquetar varias rutas».
- [ ] 3.3 Publicar `GET`, `PATCH` y `DELETE` de `/etiquetas`; comprobar los dos escenarios de «Consultar las etiquetas», los cuatro de «Renombrar y unir etiquetas», «Eliminar una etiqueta en uso» y «Etiqueta ajena».

## 4. Búsqueda y filtros en la API

- [ ] 4.1 Añadir `texto` a `GET /rutas` y `/rutas/calendario`; comprobar los cuatro escenarios de «Búsqueda por texto».
- [ ] 4.2 Añadir `etiqueta`, repetible, a ambas; comprobar los tres escenarios de «Filtro por etiquetas» y «Calendario con texto y etiquetas».

## 5. Papelera en la API

- [ ] 5.1 Publicar `POST /rutas/papelera` y `GET /papelera`; comprobar los dos escenarios de «Enviar a la papelera», «Fuera del historial» y los dos de «Consultar la papelera».
- [ ] 5.2 Publicar `POST /papelera/restaurar`; comprobar los tres escenarios de «Restaurar».
- [ ] 5.3 Crear `destroyRoutes` y publicar `DELETE /papelera/:id` y `DELETE /papelera`; comprobar en la base de datos los cinco escenarios de «Borrado definitivo», sin archivos huérfanos ni rutas borradas de más.
- [ ] 5.4 Crear la purga periódica y conectarla al arranque y a la parada; comprobar, con el instante inyectado, «Antes y después del plazo», «Purga», «Fallo de la purga» y «Parada durante la purga».
- [ ] 5.5 Comprobar «Papelera ajena» en las cinco operaciones y «Eliminar la cuenta con etiquetas».

## 6. Importación y descargas en la API

- [ ] 6.1 Conservar la actividad corregida en los dos reemplazos; comprobar «Actividad corregida» y «Actividad sin corregir», y que los demás escenarios de «Reemplazar una ruta» y «Prioridad del JSON» siguen pasando.
- [ ] 6.2 Detectar las rutas de la papelera y purgar antes las caducadas de la cuenta; comprobar los tres escenarios de «Rutas de la papelera al importar» e «Importar una caducada sin purgar».
- [ ] 6.3 Añadir `restaurar` a `POST /importaciones`; comprobar los siete escenarios de «Restaurar con un archivo».
- [ ] 6.4 Leer del JSON nombre, notas y etiquetas; comprobar los cuatro escenarios de «Datos personales del JSON» y «Datos personales al reemplazar».
- [ ] 6.5 Incluir los datos en el JSON y el GPX; comprobar «Notas y etiquetas en el GPX», «Ruta sin datos personales en GPX», «Datos personales de ida y vuelta» y «Compatible con la app», y el orden de los elementos que exige el esquema GPX 1.1.

## 7. Edición y etiquetas en la web

- [ ] 7.1 Crear el selector de etiquetas; comprobar con Playwright los dos escenarios de «Elegir etiquetas en la web».
- [ ] 7.2 Mostrar notas y etiquetas en el detalle, con el formulario de edición y el aviso junto a las descargas; comprobar los cinco escenarios de «Edición en la página» y los dos de «Aviso de los datos personales».
- [ ] 7.3 Crear la página de etiquetas; comprobar los seis escenarios de «Página de etiquetas».

## 8. Historial en la web

- [ ] 8.1 Añadir la búsqueda y las etiquetas a los filtros, a la dirección y al calendario, y mostrar las etiquetas en las tarjetas; comprobar los cinco escenarios de «Filtros en la página» y «Filtros del calendario», con tests unitarios de la dirección.
- [ ] 8.2 Crear el modo de selección y sus acciones; comprobar los seis escenarios de «Selección de varias rutas» y «Borrar varias», con tests unitarios del máximo de 100.
- [ ] 8.3 Añadir los enlaces a «Etiquetas» y «Papelera»; comprobar «Del historial a etiquetas y papelera».

## 9. Papelera en la web

- [ ] 9.1 Añadir «Enviar a la papelera» al detalle, con el aviso y «Deshacer»; comprobar «Borrar y deshacer».
- [ ] 9.2 Crear la página de la papelera; comprobar los cinco escenarios de «Página de la papelera».
- [ ] 9.3 Añadir a la importación el resultado «En la papelera» y «Restaurar»; comprobar los tres escenarios de «Restaurar desde la importación», «Ruta en la papelera» y «Resumen final», con tests unitarios de la cola.
- [ ] 9.4 Revisar capturas del historial con selección, el detalle en edición, las etiquetas y la papelera en ambos temas a 360 y 1280 píxeles, y comprobar que el test de contraste cubre cualquier color nuevo.

## 10. Guías e integración

- [ ] 10.1 Explicar en `docs/instalacion.md` la papelera: su plazo, el original compartido, las copias de seguridad y el texto buscado en los registros del proxy, y actualizar el estado en `README.md`; revisar que coincide con lo construido.
- [ ] 10.2 Ampliar `npm run smoke` para editar una ruta, enviarla a la papelera y restaurarla dentro de la imagen; comprobar que termina bien.
- [ ] 10.3 Comprobar que cada escenario de las specs tiene un test con su nombre y que `npm run verify`, `npm run test:integration` y `npm run test:e2e` terminan bien.

## Workflow follow-up

- Verificar el cambio con `/os-verify` y revisar el informe antes de archivar.
- Al archivar, marcar el cambio y sus tres puntos por resolver en `docs/hoja-de-ruta.md`.
