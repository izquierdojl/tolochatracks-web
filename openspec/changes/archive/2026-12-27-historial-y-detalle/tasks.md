# Tasks

Cada test lleva en su nombre el del escenario que cubre. Antes de cerrar cada grupo: `npm run verify`; si toca la base de datos, `npm run test:integration`; si toca la interfaz, `npm run test:e2e`.

## 1. Preparación

- [x] 1.1 Confirmar que la persona responsable ha aprobado `leaflet`, `recharts`, `react-is` y `@types/leaflet`, añadirlas a `apps/web` y comprobar que `npm ci`, `npm audit` y `npm run build` terminan bien.
- [x] 1.2 Dividir el cambio 4 en `docs/hoja-de-ruta.md`, con `edicion-y-papelera` y lo que debe resolver (actividad corregida al reemplazar, restaurar desde la importación y original compartido con la papelera), y registrar la decisión con su fecha; comprobar que no se pierde ningún punto del cambio original.

## 2. Miniatura y fechas

- [x] 2.1 Crear la migración `0006` y su tipo; comprobar en MariaDB la ida y vuelta con rutas ya guardadas, y actualizar en `docs/instalacion.md` los pasos de vuelta atrás.
- [x] 2.2 Calcular la miniatura al importar y al reemplazar; comprobar los tres escenarios de «Miniatura».
- [x] 2.3 Crear la conversión entre días de la cuenta e instantes, con los tipos de `Temporal`; comprobar con tests unitarios «Medianoche en la zona de la cuenta» y «Cambio de hora», con una zona sin medianoche ese día.

## 3. Listado y calendario en la API

- [x] 3.1 Publicar `GET /rutas` con páginas, filtros y totales; comprobar los cuatro escenarios de «Listado de rutas», los cinco de «Filtros» y «Totales de lo filtrado».
- [x] 3.2 Publicar `GET /rutas/calendario`; comprobar los tres escenarios de «Consulta del calendario» y «Rutas de otra cuenta» en ambas operaciones.

## 4. Detalle en la API

- [x] 4.1 Aplicar el límite a los parciales y a la distancia por minuto sin generarlos; comprobar los cinco escenarios de «Límite de parciales» y que las cifras de referencia siguen coincidiendo, y marcar resuelta la mejora técnica 7 en la hoja de ruta.
- [x] 4.2 Añadir las coordenadas a las series y el origen a la ruta; comprobar «Coordenadas de una muestra».
- [x] 4.3 Publicar `GET /rutas/:id/trazado`; comprobar los cinco escenarios de «Consulta del trazado», con el archivo máximo y con un tramo por punto.

## 5. Descargas en la API

- [x] 5.1 Generar el GPX, el JSON y el nombre del archivo; comprobar con tests unitarios «GPX completo», «Nombre con caracteres especiales», «JSON de una ruta importada desde GPX» y «Nombre del archivo».
- [x] 5.2 Publicar las tres descargas y documentar su tipo en OpenAPI; comprobar «Original idéntico», «Original con contenido activo», «Descargar una ruta ajena» y «Descarga de un archivo».
- [x] 5.3 Comprobar en MariaDB «Volver a importar el GPX» y «Volver a importar el JSON», comparando todas las cifras.
- [x] 5.4 Comprobar «Descarga de la ruta máxima» y que, si el cliente se va a mitad, la aplicación deja de generar el archivo.

## 6. Historial en la web

- [x] 6.1 Reunir los formatos y nombres de actividad en módulos comunes y completar los que faltan; comprobar con tests unitarios que coinciden con `formato.dart`.
- [x] 6.2 Leer y escribir los filtros en la dirección, con «Este mes» y «Este año» en la zona de la cuenta; comprobar con tests unitarios, incluida «Dirección manipulada».
- [x] 6.3 Crear la lista con totales, miniaturas, filtros y «Cargar más»; comprobar con Playwright los cinco escenarios de «Página del historial» y los tres de «Filtros en la página».
- [x] 6.4 Crear el calendario; comprobar con Playwright los tres escenarios de «Calendario en la página» y los tres de «Historial accesible».
- [x] 6.5 Añadir el enlace «Rutas», el destino al entrar y los enlaces desde la importación, y actualizar la portada; comprobar los dos escenarios de «Acceso al historial y al detalle» y los cuatro de «Páginas privadas».

## 7. Detalle en la web

- [x] 7.1 Crear la página con las cifras, cargada aparte; comprobar los cuatro escenarios de «Página de detalle» y que Leaflet y Recharts no están en el archivo principal de la compilación.
- [x] 7.2 Interceptar en todos los tests de Playwright las peticiones a otros dominios; comprobar que un test falla si alguna sale sin interceptar.
- [x] 7.3 Crear el mapa, su selector y su aviso, con las variables del tema y su contraste; comprobar los tres escenarios de «Mapa de la ruta», los tres de «Elección del mapa» y los dos de «Peticiones a terceros».
- [x] 7.4 Crear las gráficas y enlazarlas con el mapa; comprobar los dos escenarios de «Gráficas de la ruta» y los tres de «Punto de la gráfica en el mapa».
- [x] 7.5 Crear la tabla de parciales y su selector; comprobar los cuatro escenarios de «Parciales en la página».
- [x] 7.6 Añadir las descargas; comprobar los dos escenarios de «Descarga desde la web» y «Original con varias rutas».
- [x] 7.7 Comprobar los tres escenarios de «Detalle accesible» y revisar capturas del historial, el calendario y el detalle en ambos temas a 360 y 1280 píxeles.

## 8. Instalación e integración

- [x] 8.1 Explicar en `docs/instalacion.md` qué recibe el proveedor del mapa, cómo evitarlo y el efecto de `Referrer-Policy: no-referrer`, y actualizar el estado en `README.md`; revisar que coincide con lo construido.
- [x] 8.2 Ampliar `npm run smoke` para listar la ruta importada y descargar su original dentro de la imagen; comprobar que termina bien.
- [x] 8.3 Comprobar que cada escenario de las specs tiene un test con su nombre y que `npm run verify`, `npm run test:integration` y `npm run test:e2e` terminan bien.

## Workflow follow-up

- Verificar el cambio con `/os-verify` y revisar el informe antes de archivar.
- Al archivar, marcar el cambio en `docs/hoja-de-ruta.md`.
