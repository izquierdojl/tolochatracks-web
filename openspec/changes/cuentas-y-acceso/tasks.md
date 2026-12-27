# Tasks

Cada escenario de las specs necesita al menos un test con el nombre del escenario en el suyo. Cada grupo incluye los suyos.

## 1. Base de la API

- [ ] 1.1 Añadir antes un test que reproduzca el 500 con `%ZZ` y corregir `errorHandler` (design, 13); comprobar «Dirección mal codificada» en verde
- [ ] 1.2 Añadir a `waitForDatabase` el motivo en español del rechazo (design, 13); comprobar «MariaDB rechaza la conexión» con tests unitarios y contra MariaDB con una contraseña errónea, sin que aparezca en el registro
- [ ] 1.3 Añadir `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `TRUSTED_PROXIES` y `ALLOW_INSECURE_HTTP` a `config.ts`, y ocultar `ADMIN_PASSWORD` en el registro de `index.ts`; comprobar con tests «Valores por defecto» y «Valor no válido», incluidos `true`, `1` y `0.0.0.0/0`

## 2. Datos

- [ ] 2.1 Crear las migraciones `0001_crear_cuentas` y `0002_crear_sesiones`, registrarlas y dar tipo a `Database`; comprobar la ida y vuelta de las migraciones reales contra MariaDB
- [ ] 2.2 Adaptar los tests que llaman a `start` con migraciones propias o ninguna para que incluyan las reales y un administrador de prueba; comprobar que `npm run test:integration` sigue en verde sin relajar ninguna comprobación

## 3. Contraseñas y límite de intentos

- [ ] 3.1 Implementar el cálculo y la comprobación con Argon2id, la normalización y la generación de temporales; comprobar con tests unitarios que dos cálculos de la misma contraseña difieren y que un acento compuesto o descompuesto da el mismo resultado
- [ ] 3.2 Generar el módulo de contraseñas comunes con su script y su atribución, e implementar las reglas de la contraseña con mensajes en español; comprobar los escenarios de «Reglas de la contraseña»
- [ ] 3.3 Implementar el contador de intentos con reserva previa, reloj inyectable, agrupación de IPv6 y tamaño máximo; comprobar con tests unitarios los escenarios de «Límite de intentos fallidos»

## 4. Acceso a las operaciones

- [ ] 4.1 Añadir `access` obligatorio y `params` a `RouteDefinition`, y declararlos en las operaciones existentes y de prueba; comprobar que omitir `access` no compila
- [ ] 4.2 Implementar `authenticate`, la lectura y escritura de la cookie y los plazos de la sesión; comprobar los escenarios de «Duración de la sesión» y «Protección de la sesión» con el reloj simulado
- [ ] 4.3 Aplicar en `registerRoutes` las comprobaciones de cifrado, origen, identidad y permiso en el orden del diseño, y configurar `trust proxy`; comprobar los escenarios de «Conexión cifrada» y «Peticiones de otros sitios»
- [ ] 4.4 Incluir el acceso y los parámetros en OpenAPI, y `Cache-Control: no-store` en las respuestas privadas y de sesión; comprobar «Acceso en la documentación», «Datos de una cuenta» y que «Documentación completa» sigue en verde
- [ ] 4.5 Añadir el test que recorre todas las operaciones sin sesión, con contraseña temporal y sin rol; comprobar «Operación privada sin sesión», «Operaciones públicas» y «Operación antes del cambio»

## 5. Sesión y cuenta propia

- [ ] 5.1 Implementar `POST`, `GET` y `DELETE /sesion`; comprobar contra MariaDB los escenarios de «Inicio de sesión», «Sesiones simultáneas y cierre», «Intentos simultáneos» y «Temporal caducada»
- [ ] 5.2 Implementar `PUT /cuenta/clave`; comprobar los escenarios de «Cambio de contraseña» y «Después del cambio»
- [ ] 5.3 Implementar `PATCH /cuenta` y `GET /zonas-horarias`; comprobar los escenarios de «Datos propios», incluido que otra cuenta no cambia
- [ ] 5.4 Comprobar «Registros de una visita completa» con un test que recorra el flujo y revise todo lo escrito en el registro

## 6. Gestión de cuentas

- [ ] 6.1 Crear el primer administrador en `start`; comprobar contra MariaDB los escenarios de «Primer administrador», incluidos los arranques simultáneos
- [ ] 6.2 Implementar el listado y el alta; comprobar los escenarios de «Listado de cuentas» y «Alta de cuentas»
- [ ] 6.3 Implementar los cambios de correo, rol y estado con la transacción del diseño; comprobar los escenarios de «Permisos de administración», «Cambios por el administrador» y «Desactivación y reactivación»
- [ ] 6.4 Implementar la contraseña temporal y la eliminación; comprobar los escenarios de «Contraseña temporal por olvido» y «Eliminación de cuentas»
- [ ] 6.5 Comprobar «Acción sobre la cuenta propia» y «Acciones cruzadas simultáneas», esta última repetida varias veces y con cada tipo de acción
- [ ] 6.6 Crear el comando `reset-admin` y su script de npm; comprobar los escenarios de «Recuperación desde el servidor»

## 7. Preparación de los tests de navegador

- [ ] 7.1 Hacer que `e2e/server.ts` use la aplicación real con una base de datos temporal, un administrador de prueba y limpieza al parar; comprobar que los tests de navegador actuales siguen en verde
- [ ] 7.2 Añadir `npm run test:db:up` al trabajo `navegador` de `ci-main.yml` y actualizar `scripts/test/ci.test.ts` y `docs/desarrollo.md`; comprobar con `npm run verify`

## 8. Web

- [ ] 8.1 Crear el cliente HTTP común, la consulta de sesión y el componente que protege las rutas, y fijar `changeOrigin: false` en el proxy de Vite; comprobar que se puede entrar con `npm run dev`
- [ ] 8.2 Crear `/acceso` y `/cambiar-clave`; comprobar los escenarios de «Páginas privadas» y «Pantalla de acceso»
- [ ] 8.3 Adaptar la cabecera a la sesión y actualizar los textos de la portada; comprobar los escenarios de «Navegación según la cuenta», también a 360 píxeles
- [ ] 8.4 Implementar el aviso de sesión caducada y el vaciado de la caché; comprobar los escenarios de «Sesión caducada»
- [ ] 8.5 Crear `/cuenta`; comprobar «Guardar los datos»
- [ ] 8.6 Crear `/administracion/cuentas` con sus diálogos; comprobar los escenarios de «Gestión de cuentas en la web»
- [ ] 8.7 Comprobar «Uso con teclado de los formularios» y que los colores nuevos, si los hay, cumplen el test de contraste en ambos temas

## 9. Instalación

- [ ] 9.1 Actualizar `.env.example` y `docker-compose.yml` con las cuatro variables; comprobar con `docker compose config` que las opcionales vacías no dan error
- [ ] 9.2 Ampliar `docs/instalacion.md`: primer administrador, Caddy con `TRUSTED_PROXIES` y su advertencia, uso sin HTTPS, recuperación, actualización desde 0.1.0 y pérdida de cuentas al revertir. Marcar el comando de recuperación para la prueba de humo
- [ ] 9.3 Ampliar `scripts/smoke.ts` con «Primera instalación» entrando como administrador, «Falta el primer administrador», «Administrador retirado de la configuración» y «Recuperar un administrador», e incluir la contraseña del administrador en la revisión de secretos; comprobar con `npm run smoke`
- [ ] 9.4 Actualizar `README.md`: estado del proyecto y variables necesarias para el desarrollo local; comprobar los comandos en un clon limpio

## 10. Comprobación final

- [ ] 10.1 Ejecutar `npm run verify`, `npm run test:integration`, `npm run test:e2e` y `npm run smoke`, todos en verde
- [ ] 10.2 Comprobar que cada escenario de las specs del cambio aparece en el nombre de al menos un test

## Workflow follow-up

- Una persona lee el informe de verificación antes de archivar.
- Al archivar, actualizar `docs/hoja-de-ruta.md`: marcar el cambio y las mejoras 1 y 2, y anotar que el tema sigue en el navegador en lugar de en la cuenta.
- La versión y la publicación las decide la persona responsable. Hay cambios de instalación, por lo que se propone la 0.2.0.
