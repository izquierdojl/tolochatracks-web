# Tasks

Cada test lleva en su nombre el del escenario que cubre. Antes de cerrar cada grupo: `npm run verify`; si toca la base de datos, `npm run test:integration`; si toca la interfaz, `npm run test:e2e`.

## 1. Preparación

- [ ] 1.1 Confirmar que la persona responsable ha aprobado `saxes`, añadirla a `apps/api` y comprobar que `npm ci`, `npm audit` y `npm run build` terminan bien.
- [ ] 1.2 Actualizar en `docs/hoja-de-ruta.md` el límite a 100 archivos por subida y registrar esa decisión con su fecha; comprobar que no queda ninguna mención vigente a 50.

## 2. Cálculos

- [ ] 2.1 Crear el generador de rutas ficticias con los casos del apartado 11 de `design.md`; comprobar con un test que dos ejecuciones dan el mismo resultado.
- [ ] 2.2 Crear `generate_test.dart` y `npm run reference:update`, ejecutarlo con la app 0.13.3 y guardar las referencias; comprobar que no modifica la carpeta de la app y que repetirlo no cambia los archivos.
- [ ] 2.3 Portar la distancia, los filtros, la detección de movimiento y el resumen; comprobar con las referencias «Comparación con la app» y con tests propios los cinco escenarios de «Cifras de resumen».
- [ ] 2.4 Portar los parciales, la distancia por minuto y las series; comprobar con las referencias «Todos los parciales» y el resto de «Comparación con la app».
- [ ] 2.5 Aplicar las ventanas del apartado 9 de `design.md`; comprobar «Puntos muy seguidos» y que las referencias siguen coincidiendo.
- [ ] 2.6 Documentar en `docs/desarrollo.md` cómo regenerar las referencias y qué hacer si cambia la app; comprobarlo siguiendo la guía.

## 3. Lectura de archivos

- [ ] 3.1 Reconocer el formato por el contenido y la codificación; comprobar «Formato por contenido» y «Formato no admitido», con BOM y archivo vacío.
- [ ] 3.2 Leer el JSON con las reglas del apartado 4 de `design.md`; comprobar los dos escenarios de JSON de «Pausas», «Ruta sin finalizar», «Formato posterior», «Sin identificador o inicio» y «Archivo dañado».
- [ ] 3.3 Leer el GPX con las reglas del apartado 5; comprobar «Entidades en el XML», «GPX sin tracks», «GPX sin fechas», los dos escenarios de GPX de «Pausas» y los cuatro de «Actividad y nombre», con GPX 1.0, 1.1 y prefijos.
- [ ] 3.4 Aplicar los límites comunes y contar los puntos descartados; comprobar «Puntos insuficientes», «Duración imposible» y «Puntos descartados».

## 4. Datos

- [ ] 4.1 Crear las migraciones `0003`, `0004` y `0005` y los tipos de sus tablas; comprobar en MariaDB la ida y vuelta de las migraciones.
- [ ] 4.2 Guardar y leer archivos comprimidos en partes; comprobar en MariaDB «Original intacto» con 25 MB de datos que no se comprimen.
- [ ] 4.3 Guardar una ruta con su trazado, su resumen y su original en una transacción; comprobar «Puntos de mala calidad», «Distancia cero» y «Fallo al guardar».
- [ ] 4.4 Comprobar en MariaDB «Eliminar la cuenta», sin filas huérfanas en ninguna tabla, y «Desactivar la cuenta».

## 5. Importación en la API

- [ ] 5.1 Añadir `rawBody` a `RouteDefinition`, a `registerRoutes` y a OpenAPI; comprobar «Demasiado grande», que sin sesión se responde 401 antes de leer el cuerpo y que las demás operaciones conservan su límite.
- [ ] 5.2 Publicar `POST /importaciones` con la respuesta del apartado 3 de `design.md`; comprobar «JSON de la app», «GPX de la app» y «Varios tracks».
- [ ] 5.3 Detectar las repetidas con la cuenta bloqueada; comprobar los siete escenarios de «Rutas repetidas», con los márgenes exactos y peticiones simultáneas.
- [ ] 5.4 Implementar el reemplazo automático y el solicitado; comprobar los dos escenarios de «Prioridad del JSON» y los cinco de «Reemplazar una ruta».
- [ ] 5.5 Comprobar «Reemplazar una ruta ajena» y «Registros de una importación», con los fragmentos que `JSON.parse` incluye en sus errores.

## 6. Consulta de las cifras

- [ ] 6.1 Publicar `GET /rutas/:id/estadisticas`; comprobar los cuatro escenarios de «Consulta de las cifras» y «Consultar una ruta ajena», también como administrador.
- [ ] 6.2 Comprobar «Archivo máximo»: importar 25 MB mientras se consulta el estado del servicio. Si no se cumple el límite, pasar la lectura y el cálculo a un hilo aparte.

## 7. Web

- [ ] 7.1 Admitir en el cliente HTTP cuerpos binarios, plazo propio y el 413 de un proxy; comprobar con tests unitarios y «Límite del proxy».
- [ ] 7.2 Crear los formatos de distancia, duración y fecha; comprobar con tests unitarios que coinciden con los de la app, incluida la zona horaria de la cuenta.
- [ ] 7.3 Crear la cola de subida; comprobar con tests unitarios el orden, los límites, los fallos y la parada.
- [ ] 7.4 Crear la página `/importar` y su enlace, y actualizar la portada; comprobar con Playwright los cinco escenarios de «Página de importación» y los cuatro de «Resultado de la importación».
- [ ] 7.5 Añadir reemplazar y reintentar; comprobar con Playwright los dos escenarios de «Reemplazar desde la web» y los otros cuatro de «Interrupciones de la subida».
- [ ] 7.6 Comprobar con Playwright los dos escenarios de «Importación accesible» y revisar capturas en ambos temas a 360 y 1280 píxeles.

## 8. Instalación e integración

- [ ] 8.1 Añadir a `docs/instalacion.md` el tamaño máximo en Nginx y la vuelta atrás con pérdida de rutas; actualizar el estado en `README.md`; revisar que los pasos coinciden con las migraciones creadas.
- [ ] 8.2 Ampliar `npm run smoke` para importar una ruta ficticia y recuperarla tras la copia y la restauración; comprobar que termina bien.
- [ ] 8.3 Comprobar que cada escenario de las specs tiene un test con su nombre y que `npm run verify`, `npm run test:integration` y `npm run test:e2e` terminan bien.

## Workflow follow-up

- Verificar el cambio con `/os-verify` y revisar el informe antes de archivar.
- Al archivar, marcar el cambio 3 en `docs/hoja-de-ruta.md`.
