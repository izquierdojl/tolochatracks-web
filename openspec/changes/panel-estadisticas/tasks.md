# Tasks

Cada test lleva en su nombre el del escenario que cubre. Antes de cerrar cada grupo: `npm run verify`; si toca la API o sus consultas, `npm run test:integration`; si toca la interfaz, `npm run test:e2e`. Los recorridos y textos de los tests son ficticios.

## 1. Estadísticas en la API

- [ ] 1.1 Añadir a `tracks/dates.ts` los periodos de semana, mes y año con sus tramos; comprobar con tests unitarios la semana entre dos años, febrero bisiesto, el año, los días de cambio de hora y las fechas límite `1000-01-06` y `9999-12-26`.
- [ ] 1.2 Crear en `tracks/overview.ts` la función pura que suma totales, tramos y reparto; comprobar con tests unitarios los tres escenarios de «Velocidad media del panel» y los tres de «Rutas sin altitud».
- [ ] 1.3 Extraer a `routes/fields.ts` los esquemas de actividad y etiquetas y publicar `GET /estadisticas`; comprobar en MariaDB los cinco escenarios de «Estadísticas de un periodo», los dos de «Día de cada ruta en el panel» y «Mismas sumas que el historial», y que los tests del historial siguen pasando.
- [ ] 1.4 Publicar `GET /estadisticas/records`; comprobar los tres escenarios de «Récords».
- [ ] 1.5 Comprobar en ambas operaciones los tres escenarios de «Filtros del panel» y los tres de «Privacidad del panel», y que las dos figuran en el documento OpenAPI.

## 2. Calendario anual en la API

- [ ] 2.1 Extraer de `calendar()` el reparto por días y publicar `GET /rutas/calendario/anual`; comprobar los cuatro escenarios de «Consulta del calendario anual» y que los del calendario mensual pasan sin cambios.

## 3. Inicio y destino al entrar

- [ ] 3.1 Mover la presentación a `WelcomePage`, actualizar su texto y hacer que `HomePage` elija según la sesión, con un panel provisional que solo muestre su título; comprobar con Playwright «Página de inicio», «Sin recursos de terceros» y los cuatro escenarios de «Inicio según la sesión», y que la presentación no descarga Recharts.
- [ ] 3.2 Cambiar a `/` el destino de `safeReturn` y los tests afectados; comprobar los cuatro escenarios de «Páginas privadas» y que, si la sesión caduca en `/?periodo=anual`, al entrar se vuelve a esa dirección.

## 4. Panel en la web

- [ ] 4.1 Crear `tracks/overview.ts` con la lectura y escritura de la dirección, los periodos anterior y siguiente y sus títulos; comprobar con tests unitarios los valores por defecto, los no válidos, `media` sin actividad y los títulos entre meses y años.
- [ ] 4.2 Crear la página con el selector de periodo, las flechas, los filtros y los totales, y añadir sus consultas a `useRefresh`; comprobar «Cambiar de periodo», «Aviso de rutas sin altitud» y los dos escenarios de «Dirección del panel», y que al borrar una ruta cambian los totales sin recargar.
- [ ] 4.3 Extraer los estilos comunes de `Charts.tsx`, permitir opciones desactivadas en `Choice` y crear la gráfica con su tabla para lector de pantalla; comprobar los cuatro escenarios de «Gráfica del panel» y «Gráfica descrita», y que los tests de las gráficas del detalle siguen pasando.
- [ ] 4.4 Crear el reparto; comprobar «Comparar actividades», con tests unitarios del orden y de los porcentajes, también sin valor y con un total de 0.
- [ ] 4.5 Crear el bloque de récords; comprobar «Ver el panel» y «Del récord a su ruta».
- [ ] 4.6 Añadir los estados de la página; comprobar los cuatro escenarios de «Estados del panel».
- [ ] 4.7 Comprobar «Panel con teclado» y «Panel en el móvil», revisar capturas en ambos temas a 360 y 1280 píxeles y añadir al test de contraste cualquier combinación de colores nueva.
- [ ] 4.8 Actualizar el estado en `README.md` y explicar en `docs/instalacion.md` que esta versión no tiene migraciones y que se puede volver a la anterior sin revertir nada; comprobar que coincide con lo construido.

## 5. Calendario anual en la web

- [ ] 5.1 Crear `YearView` y los enlaces «Mes» y «Año» dentro del calendario; comprobar «Ver el año», «Abrir un mes», «Cambiar de año», «Año vacío» y «Fallo al cargar el año», con tests unitarios del mes que se abre al volver con «Mes».
- [ ] 5.2 Comprobar «Año accesible» y revisar capturas en ambos temas a 360 y 1280 píxeles.

## 6. Integración

- [ ] 6.1 Ampliar `npm run smoke` para pedir las estadísticas del año de la ruta importada y los récords dentro de la imagen; comprobar que termina bien.
- [ ] 6.2 Comprobar que cada escenario de las specs tiene un test con su nombre y que `npm run verify`, `npm run test:integration` y `npm run test:e2e` terminan bien.

## Workflow follow-up

- Verificar el cambio con `/os-verify` y revisar el informe antes de archivar.
- Al archivar, marcar el cambio y sus puntos en `docs/hoja-de-ruta.md` y sustituir allí las decisiones por un enlace a la spec.
