# Tasks

Cada test lleva en su nombre el del escenario que cubre. Antes de cerrar cada grupo: `npm run verify`; si toca la API o la base de datos, `npm run test:integration`; si toca la interfaz, `npm run test:e2e`. Nombres, rutas, fotos y coordenadas de los tests son ficticios.

## 1. Vista por defecto en la API

- [x] 1.1 Crear la migración `0012_anadir_vista_rutas` y el tipo de la columna; comprobar en MariaDB «Vista de las cuentas existentes» y la ida y vuelta con una cuenta guardada. Fijar por nombre la última migración del test que hoy revierte cinco, para que siga probando las de edición y papelera.
- [x] 1.2 Separar en `accounts/model.ts` la cuenta propia de la listada, añadir `vistaRutas` solo a la propia y admitirla en `PATCH /cuenta`; comprobar «Cambiar la vista por defecto», «Vista por defecto no válida» y «Gestión sin avatar ni vista», esta última con las claves exactas de las respuestas de listar, crear y cambiar cuentas, y que los demás tests de «Datos propios» siguen pasando.

## 2. Avatar en la API

- [x] 2.1 Crear `accounts/avatar-image.ts` con la comprobación del JPEG; comprobar con tests unitarios «Formato o medidas no admitidos» y «Avatar con datos ocultos», también con longitudes de segmento falsas, una miniatura en `APP0`, dos `SOF`, JPEG progresivos y datos tras el final.
- [x] 2.2 Crear la migración `0013_crear_avatares`, con su tipo, y añadir la tabla a los tests de migraciones; comprobar la ida y vuelta.
- [x] 2.3 Publicar `GET`, `PUT` y `DELETE /cuenta/avatar` y añadir `avatarEn` a la cuenta propia; comprobar en MariaDB los cuatro escenarios de «Avatar propio», «Formato o medidas no admitidos» con el avatar anterior intacto, «Avatar demasiado grande», y que las tres figuran en el documento OpenAPI.
- [x] 2.4 Comprobar «Avatar de otra cuenta», «Avatar sin acceso», «Registros sin el avatar» y de nuevo «Gestión sin avatar ni vista» con un avatar guardado, además de la eliminación de la cuenta durante el envío.

## 3. Configuración y direcciones

- [x] 3.1 Sustituir `AccountPage` por `SettingsPage` en `/configuracion`, con las secciones «Perfil», «Rutas», «Contraseña» y «Acerca de», y pasar `/cuenta` a redirección; adaptar los tests afectados y comprobar «Guardar los datos», «Uso con teclado de los formularios», «Dirección anterior de la cuenta» y los cuatro escenarios de «Páginas privadas».
- [x] 3.2 Devolver la versión en `useHealth`, mover «Acerca de» a su sección, redirigir `/acerca`, enlazar la documentación desde la portada y retirar `AboutPage`; adaptar los tests de `web.spec.ts` que la usan y comprobar los tres escenarios de «Información de la aplicación», «Dirección anterior de «Acerca de»», con el foco en la sección, y «Volver atrás desde una dirección anterior».
- [x] 3.3 Añadir la elección de la vista por defecto, con el `scope` común de las mutaciones de la cuenta; comprobar que se guarda, se confirma y se conserva al recargar, y «Fallo al guardar la vista». La parte de «Elegir la vista por defecto» que abre las tarjetas se comprueba en 5.3.

## 4. Menú de usuario y avatar en la web

- [x] 4.1 Crear `account/initials.ts` y `Avatar`; comprobar con tests unitarios las iniciales con una palabra, varias, acentos y emojis.
- [x] 4.2 Crear `UserMenu`, quitar de la cabecera el nombre, el botón y los enlaces «Mi cuenta», «Cuentas» y «Acerca de», y adaptar `signIn` y los tests que cierran la sesión; comprobar los cinco escenarios de «Menú de usuario», los tres de «Navegación según la cuenta», «Cerrar sesión desde el panel» y «Cambio de cuenta».
- [x] 4.3 Crear `account/jpeg.ts` y `account/avatar.ts`; comprobar con tests unitarios que se quitan `APP1` a `APP15` y los comentarios sin tocar lo demás, y que el resultado pasa la comprobación del servidor.
- [x] 4.4 Añadir el avatar a «Perfil»; comprobar con Playwright los siete escenarios de «Avatar en la web», leyendo el cuerpo enviado en «Foto con ubicación», y «Datos sin guardar».
- [x] 4.5 Comprobar «Configuración en el móvil» y revisar capturas de la página y del menú abierto en ambos temas a 360 y 1280 píxeles. Dejar anotado en el informe si no se ha podido probar el avatar en Safari y Firefox.

## 5. Tarjetas

- [x] 5.1 Crear `tracks/views.ts`, añadir la pestaña «Tarjetas» y escribir siempre la vista en las pestañas; comprobar con tests unitarios la vista de la dirección, la configurada y la no válida, y que los tests del calendario mensual y anual siguen pasando.
- [x] 5.2 Añadir la presentación en tarjetas a `RouteList` y `ListView` y el tamaño grande a `Thumbnail`; comprobar «Ver las tarjetas», «Cargar más tarjetas», «Tarjeta sin miniatura», «Estados de las tarjetas» y «Tarjetas sin terceros», y que la lista y las rutas del día no cambian.
- [x] 5.3 Comprobar los cinco escenarios de «Vista por defecto del historial» y «Elegir la vista por defecto» completo.
- [x] 5.4 Comprobar «Cambiar entre lista y tarjetas» y «Selección en tarjetas», y que los demás escenarios de «Selección de varias rutas» siguen pasando.
- [x] 5.5 Comprobar «Tarjetas accesibles» y revisar capturas en ambos temas a 360, 768 y 1280 píxeles, con nombres largos y meses de una sola ruta.

## 6. Documentación de la versión

- [x] 6.1 Actualizar `README.md` y `docs/instalacion.md`: las dos migraciones, lo que se pierde al revertirlas y las reversiones hasta cada versión anterior (2, 7, 8, 11 y 13); comprobar los números contra `db/migrations/index.ts`.

## 7. Integración

- [x] 7.1 Ampliar `npm run smoke` para guardar un avatar y una vista antes de la copia y comprobar que siguen tras restaurarla; comprobar que termina bien.
- [x] 7.2 Comprobar que cada escenario de las specs tiene un test con su nombre, que no quedan textos ni enlaces a «Mi cuenta», `/cuenta` o `/acerca` en la web salvo las redirecciones y las direcciones de la API, y que `npm run verify`, `npm run test:integration` y `npm run test:e2e` terminan bien.

## Workflow follow-up

- Antes de empezar, la persona responsable decide si se trabaja en `dev` o en una rama nueva.
- Verificar el cambio con `/os-verify` y revisar el informe antes de archivar.
- Al archivar, añadir el cambio a `docs/hoja-de-ruta.md`, con un enlace a la propuesta.
