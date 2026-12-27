# Tasks

Cada test lleva en su nombre el del escenario que cubre.

## 1. Repositorio

- [x] 1.1 Revisar los archivos existentes en busca de secretos, correos y rutas personales, y ampliar `.gitignore` con los artefactos de Playwright; comprobar con `git status` y una búsqueda sin resultados.
- [ ] 1.2 Hacer el primer commit en `main` con los archivos SDD y crear `dev` a partir de él; comprobar con `git branch` que ambas apuntan al mismo commit.
- [ ] 1.3 Pedir confirmación a la persona responsable y crear el repositorio público `izquierdojl/tolochatracks-web`, subir ambas ramas y marcar `dev` como predeterminada; comprobar con `gh repo view`.
- [ ] 1.4 Activar las alertas y las actualizaciones de seguridad de Dependabot; comprobar con `gh api`.

## 2. Estructura del monorepo

- [ ] 2.1 Crear el `package.json` raíz con workspaces, `.nvmrc` con Node 26 y TypeScript en modo strict para `apps/api`, `apps/web` y `e2e`, con versión `0.1.0`; comprobar que `npm ci` y `npm run typecheck` terminan bien.
- [ ] 2.2 Configurar ESLint, Vitest y los comandos `verify`, `test:integration`, `test:e2e` y `build`; comprobar que `npm run verify` termina bien.
- [ ] 2.3 Añadir `LICENSE` (MIT, como los proyectos hermanos) y un `README.md` con objetivo, estado y desarrollo local; comprobar que los comandos descritos funcionan en un clon limpio.
- [ ] 2.4 Contrastar `AGENTS.md`, ya redactado, con la estructura y los comandos creados, y corregir lo que no coincida; comprobar que existen todas las carpetas, archivos y comandos que cita.

## 3. API

- [ ] 3.1 Implementar la configuración validada con Zod y la ocultación de secretos en mensajes y registros; comprobar con tests unitarios de los dos escenarios de «Configuración validada».
- [ ] 3.2 Crear la aplicación Express con el prefijo `/api/v1`, el formato de error único y el 404 en JSON; comprobar con Supertest los escenarios de «API versionada» y «Formato de error único».
- [ ] 3.3 Implementar `GET /api/v1/health` con versión, estado de la base de datos y límite de espera; comprobar con una base de datos simulada los tres escenarios de «Estado del servicio».
- [ ] 3.4 Generar OpenAPI 3.1 desde los esquemas Zod y servir la página de consulta sin recursos externos; comprobar con tests los tres escenarios de «Documentación de la API».
- [ ] 3.5 Implementar la parada ordenada; comprobar con un test que envía la señal de parada durante una petición.
- [ ] 3.6 Servir los archivos de la web y sus direcciones internas sin capturar las de `/api`; comprobar con Supertest.

## 4. Persistencia

- [ ] 4.1 Añadir un servicio MariaDB 12.3 para tests y documentar su uso; comprobar que `npm run test:integration` conecta con él.
- [ ] 4.2 Configurar Kysely con `mysql2`, `utf8mb4` y UTC con milisegundos; comprobar con tests de integración los dos escenarios de «Texto y fechas sin pérdida».
- [ ] 4.3 Implementar la espera a la base de datos con límite de 60 segundos; comprobar con tests de reloj simulado los dos escenarios de «Espera a la base de datos».
- [ ] 4.4 Implementar el registro de migraciones y su aplicación al arrancar; comprobar con migraciones de prueba en MariaDB los cuatro escenarios de «Migraciones al arrancar».
- [ ] 4.5 Implementar el comando de reversión con `--confirmar`; comprobar en MariaDB los cuatro escenarios de «Migraciones reversibles».
- [ ] 4.6 Comprobar con MariaDB real la caída y la recuperación descritas en «Estado del servicio».
- [ ] 4.7 Documentar en `docs/desarrollo.md` cómo escribir migraciones, con un único cambio de esquema en cada una; comprobar siguiendo la guía con una migración de prueba.

## 5. Web

- [ ] 5.1 Crear la aplicación React con Vite, Tailwind 4, la paleta de Tolocha y las variables de ambos temas; comprobar con un test unitario el escenario «Contraste».
- [ ] 5.2 Crear el emblema, la ilustración de la sierra, la cabecera y la página de inicio; comprobar con Playwright los dos escenarios de «Identidad de Tolocha» y revisar capturas de ambos temas.
- [ ] 5.3 Implementar el selector de tema; comprobar con Playwright los tres escenarios de «Tema claro y oscuro».
- [ ] 5.4 Ajustar la estructura a 360 y 1280 píxeles y al uso con teclado; comprobar con Playwright los escenarios de «Adaptación a la pantalla» y «Uso con teclado».
- [ ] 5.5 Implementar la navegación y la página de dirección inexistente; comprobar con Playwright los dos escenarios de «Navegación por direcciones».
- [ ] 5.6 Implementar el aviso de servicio no disponible con «Reintentar»; comprobar con Playwright los dos escenarios de «Servicio no disponible».

## 6. Docker

- [ ] 6.1 Crear el `Dockerfile` por etapas con usuario sin privilegios y comprobación de salud, y su `.dockerignore`; comprobar que la imagen se construye y que el proceso no es de administrador.
- [ ] 6.2 Crear `docker-compose.yml` y `.env.example` con contraseñas obligatorias, volumen de MariaDB y puerto solo local; comprobar con `docker compose config` con y sin las variables.
- [ ] 6.3 Crear el script de humo que cubra los escenarios de arranque, conservación, exposición y parada de `despliegue`; comprobar que termina bien y que solo borra los recursos que él crea.
- [ ] 6.4 Escribir `docs/instalacion.md` con instalación, proxy HTTPS, actualización, copia, restauración y vuelta atrás; comprobar con el script el escenario «Copia y restauración».

## 7. Versiones e integración continua

- [ ] 7.1 Crear los scripts que suben la versión en todos los paquetes y la comprueban frente a la última publicada; comprobar con tests unitarios los cuatro escenarios de «Versión nueva en cada publicación».
- [ ] 7.2 Crear el workflow de CI con los trabajos `calidad`, `integracion`, `navegador`, `imagen` y `version` según la tabla de `design.md`; comprobar con tests que leen el YAML y con una ejecución correcta en `dev`.
- [ ] 7.3 Crear el workflow de publicación, con la lógica de etiquetas existentes en un script; comprobar con tests los cuatro escenarios de «Publicación automática».
- [ ] 7.4 Crear `.github/dependabot.yml` según `design.md`; comprobar con un test que lee el YAML los escenarios «Configuración semanal» y «Versiones LTS».
- [ ] 7.5 Crear el script de solo lectura que comprueba ramas, protección y seguridad del repositorio; comprobar que detecta como pendiente la protección de `main` antes de activarla.
- [ ] 7.6 Documentar en `docs/desarrollo.md` ramas, comprobaciones, publicación y qué hacer si la protección bloquea una urgencia; comprobar que los comandos coinciden con los de `package.json`.

## 8. Comprobación integrada

- [ ] 8.1 Ejecutar en local `npm run verify`, los tests de integración, los de navegador, la compilación y el script de humo; comprobar que todos terminan bien.
- [ ] 8.2 Comprobar que cada escenario de las cinco specs tiene al menos un test o una comprobación del script correspondiente.
- [ ] 8.3 Comprobar en una rama temporal que un test unitario fallido hace fallar la CI, y borrar esa rama.
- [ ] 8.4 Proteger `main` según la spec; comprobar que el script de la tarea 7.5 termina bien.
- [ ] 8.5 Abrir el PR de `dev` a `main` con la versión `0.1.0`; comprobar que los cinco trabajos terminan bien.
- [ ] 8.6 Tras la revisión y la fusión del PR por una persona, comprobar las imágenes `0.1.0` y `latest`, la etiqueta y la release, y que la imagen se puede descargar sin iniciar sesión.

## Workflow follow-up

- Leer el informe de `/os-verify` antes de archivar.
- Archivar el cambio con `/os-archive`.
- Proponer el siguiente cambio, `cuentas-y-acceso`.
