# Tasks

Cada test lleva en su nombre el del escenario que cubre. Antes de cerrar cada grupo: `npm run verify`; si toca la base de datos, `npm run test:integration`; si toca la interfaz, `npm run test:e2e`. Los modelos, precios, fotos y recorridos de los tests son ficticios. Las decisiones numeradas son las de `design.md`.

## 1. Datos y base común

- [x] 1.1 Crear las migraciones de la `0016` a la `0020` y sus tipos en `db/schema.ts` (decisión 2); comprobar en MariaDB la ida y vuelta con rutas ya guardadas, que no cambian, y los borrados en cascada.
- [x] 1.2 Crear `accessories/names.ts` y los esquemas de entrada (decisión 3); comprobar con tests unitarios los límites de modelo, descripción, tipo y precio, y los días no válidos.
- [x] 1.3 Extraer el validador de JPEG a `images/jpeg.ts` (decisión 7); comprobar que los tests actuales del avatar pasan sin tocarlos y añadir los de medidas variables.
- [x] 1.4 Añadir el tipo `accesorio` al registro y los cambios sin valores de precio y descripción (decisión 8); comprobar con tests unitarios que esos cambios nunca llevan su valor y que los de `notas` siguen igual.
- [x] 1.5 Actualizar en `docs/instalacion.md` la sección de actualización y todos los pasos de vuelta atrás con la tabla de `design.md`; comprobar que coinciden con las migraciones registradas.

## 2. Fichas, tipos y foto en la API

- [x] 2.1 Publicar el alta, la consulta y la edición, con el tipo creado al usarlo y su entrada en el registro; comprobar los escenarios de «Fichas de accesorios», «Límites de los accesorios» y «Tipos de accesorio».
- [x] 2.2 Añadir el uso por defecto y su sustitución (decisión 4); comprobar los seis escenarios de «Uso por defecto», con peticiones simultáneas reales, y «Sustitución en el registro».
- [x] 2.3 Publicar la retirada, la reactivación y la eliminación; comprobar los escenarios de «Retirar y reactivar» y «Eliminar un accesorio», y «Vida de un accesorio».
- [x] 2.4 Publicar la gestión de los tipos; comprobar los cuatro escenarios de «Gestionar los tipos» y «Tipos en el registro».
- [x] 2.5 Publicar la foto; comprobar los cinco escenarios de «Foto del accesorio».
- [x] 2.6 Comprobar los escenarios de «Privacidad de los accesorios», «Fallo al anotar un accesorio» y la parte de fichas y fotos de «Sin cambios en accesorios», y clasificar las operaciones nuevas en el test de operaciones anotadas.

## 3. Accesorios en las rutas

- [x] 3.1 Crear `accessories/links.ts` y devolver los accesorios en el listado, la papelera, el detalle y la edición; comprobar los escenarios de «Accesorios de una ruta» y «Accesorios en el listado».
- [x] 3.2 Admitir `accesorios` en `PATCH /rutas/:id` y ajustar los automáticos al corregir la actividad (decisión 5); comprobar los escenarios nuevos de `edicion-rutas` y los de «Registro de los cambios en rutas».
- [x] 3.3 Asignar los accesorios por defecto al importar (decisiones 4 y 5); comprobar los escenarios de «Asignación automática», «Accesorios al importar» y «Accesorios por defecto en el registro», y que las respuestas de `POST /importaciones` no cambian.
- [x] 3.4 Publicar el lote; comprobar los escenarios de «Accesorios en lote» y «Accesorio retirado en una ruta».
- [x] 3.5 Publicar el recuento y la adición a rutas anteriores; comprobar los cuatro escenarios de «Añadir a rutas anteriores» y «Lote de accesorios en el registro».
- [x] 3.6 Extender `eraseRouteTexts` a los lotes de accesorios; comprobar «Lote de accesorios de rutas eliminadas» y «Accesorios de una ruta restaurada».
- [x] 3.7 Comprobar los dos escenarios de «Descargas sin accesorios», sin cambiar los exportadores.

## 4. Cifras en la API

- [x] 4.1 Crear `accessories/usage.ts` y añadir `uso` a las respuestas (decisión 6); comprobar los escenarios de «Cifras de uso» y «Coste de uso».
- [x] 4.2 Comprobar «Historial grande con accesorios» en MariaDB.

## 5. Páginas de accesorios

- [x] 5.1 Crear las consultas, `price.ts` y la página con la lista, los retirados y sus estados, y el enlace de la navegación; comprobar los escenarios de «Página de accesorios» y «Enlace a los accesorios».
- [x] 5.2 Crear el formulario y la ficha, con la sustitución, la retirada y la eliminación; comprobar los seis escenarios de «Ficha en la web».
- [x] 5.3 Preparar la foto en el navegador, subirla y pegarla (decisión 7); comprobar los cinco escenarios de «Elegir la foto en la web».
- [x] 5.4 Añadir el enlace de búsqueda; comprobar los tres escenarios de «Buscar una foto» interceptando la red, sin conectar con el buscador.
- [x] 5.5 Crear la página de tipos y las sugerencias; comprobar los cuatro escenarios de «Tipos en la web».

## 6. Accesorios en las rutas de la web

- [x] 6.1 Mostrar y editar los accesorios en el detalle, con el ajuste al cambiar la actividad; comprobar los tres escenarios de «Accesorios en el detalle» y que `defaults.ts` cumple los mismos casos que la API.
- [x] 6.2 Añadir «Accesorios» a la selección del historial; comprobar los dos escenarios de «Accesorios desde el historial», en la lista y en las tarjetas.
- [x] 6.3 Añadir «Añadir a rutas anteriores» a la ficha; comprobar los dos escenarios de «Rutas anteriores en la web».
- [x] 6.4 Añadir las frases, los campos y el filtro del registro; comprobar «Filtrar por accesorios» y una frase para cada suceso de `design.md`.
- [x] 6.5 Hacer que las cifras se actualicen tras importar, editar, borrar o restaurar rutas; comprobar en el navegador que la página de accesorios no muestra datos anteriores.
- [x] 6.6 Revisar capturas en ambos temas a 360 y 1.280 píxeles, y comprobar que el test de contraste cubre cualquier color nuevo.

## 7. Guías e integración

- [x] 7.1 Explicar en `README.md` y `docs/instalacion.md` los accesorios, lo que ocupan las fotos en las copias, el buscador externo y los derechos de las imágenes copiadas; revisar que coincide con lo construido.
- [x] 7.2 Ampliar `npm run smoke` para comprobar dentro de la imagen que una ruta importada recibe un accesorio por defecto y suma en sus cifras; comprobar que termina bien.
- [x] 7.3 Comprobar que cada escenario de las specs tiene un test con su nombre y que `npm run verify`, `npm run test:integration` y `npm run test:e2e` terminan bien.

## 8. Correcciones de la verificación

En los errores, el test que los reproduce va antes que la corrección.

- [x] 8.1 Conservar las marcas de automático y manual al enviar la misma actividad con la lista (`tracks/edit.ts`); comprobar con una ruta de correr con A automático, B por defecto después y `{actividad: "correr", accesorios: [A, B]}`: A sigue automático y B queda manual.
- [x] 8.2 Recuperar en `EditForm` la selección inicial al volver a la actividad inicial sin haber tocado la lista; comprobar en el navegador, con un accesorio automático que ya no es por defecto, que lo mostrado y lo guardado coinciden.
- [x] 8.3 Añadir `rutas` a las respuestas de accesorios y usarlo en el diálogo «Eliminar»; comprobar con una ruta en el historial y otra en la papelera que indica 2, y que `uso.salidas` es 1.
- [x] 8.4 Rechazar el mismo accesorio en `anadir` y `quitar`, e impedirlo en el diálogo del historial; comprobarlo en la API y en el navegador.
- [x] 8.5 Usar una única consulta, a partir de `visibleRoutes`, para el recuento y la adición a rutas anteriores; comprobar que sus tests pasan.
- [x] 8.6 Añadir casos cercanos a la medianoche, en los que el día UTC y el de `Europe/Madrid` difieren, a la adquisición, las rutas anteriores y la retirada; comprobar que fallarían con un cálculo en UTC.
- [x] 8.7 Comprobar en el registro que editar la descripción no guarda ni el texto anterior ni el nuevo, y que `PATCH` con `sustituir: true` anota la sustitución.
- [x] 8.8 Completar los tests de navegador de «Accesorios accesibles», «Retirar desde la ficha», «Error en el formulario del accesorio», «Ver los accesorios», «Ficha inexistente» y «Cambiar los accesorios de la selección» para que comprueben todo su escenario; añadir uno del botón «Pegar».
- [x] 8.9 Mostrar en el registro «Retirada de un accesorio», las actividades con su etiqueta y las fechas con el formato de la web; comprobar con tests unitarios.
- [x] 8.10 Comprobar que `npm run verify`, `npm run test:integration` y `npm run test:e2e` terminan bien.

## 9. Últimos detalles

- [x] 9.1 Calcular el aviso de accesorios de `EditForm` respecto a la selección inicial de la ruta y no al paso anterior; comprobar en el navegador dos cambios de actividad seguidos, y la vuelta a la inicial con la lista tocada, viendo fallar antes el test.
- [x] 9.2 Completar la prueba con teclado de «Accesorios accesibles» con reactivar, añadir a rutas anteriores, quitar la foto y eliminar un tipo, a 360 píxeles de ancho.
- [x] 9.3 Comprobar que `npm run verify` y `npm run test:e2e` terminan bien.

## 10. Fecha de adquisición en lugar de días de uso

- [x] 10.1 Quitar `dias` de `uso` en la API y agrupar las cifras en MariaDB (decisión 6); retirar el test del escenario eliminado y comprobar los demás de «Cifras de uso», «Coste de uso» y «Historial grande con accesorios».
- [x] 10.2 Mostrar en la lista y en la ficha la fecha de adquisición en el lugar de «Días de uso», y las otras cinco cifras como estaban; comprobar en el navegador «Ver los accesorios», y actualizar `README.md`.
- [x] 10.3 Comprobar que `npm run verify`, `npm run test:integration` y `npm run test:e2e` terminan bien.

## Workflow follow-up

- Verificar el cambio con `/os-verify` y revisar el informe antes de archivar.
- Al archivar, añadir el cambio y sus decisiones a `docs/hoja-de-ruta.md`, y quitar de «Fuera de la primera versión» el equipamiento, pero no las fotos de las rutas.
