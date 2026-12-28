# Tasks

Antes de empezar, consulta la tabla «Decisiones aprobadas» de `proposal.md`. Los fragmentos y los motivos están en `design.md`.

## 1. CI con resultado único

- [x] 1.1 Ampliar los tipos de `scripts/test/yaml.ts` (`name`, `needs`, `permissions`, `concurrency`, `env` y disparadores sin ramas); comprobar con `npm run typecheck`
- [x] 1.2 Integrar `ci-main.yml` en `ci.yml` con los disparadores, condiciones y concurrencia de la decisión 1, y eliminar `ci-main.yml`; actualizar `ci.test.ts` con los escenarios «PR a main», «Imagen vulnerable», «Commit fusionado» y «Dos fusiones seguidas», y comprobar que pasa
- [x] 1.3 Añadir el trabajo `ci-ok` de la decisión 2; comprobarlo con tests que ejecuten su paso con `bash` para los escenarios «Todas las comprobaciones correctas», «Comprobación fallida, cancelada u omitida» y «Resultado de dev»
- [x] 1.4 Cambiar `REQUIRED_CHECKS` a `ci-ok` en `scripts/repo-check.ts`, sin tocar los demás controles, y desligar de esa constante la lista de trabajos de `ci.test.ts`; comprobar con `repo-check.test.ts`
- [x] 1.5 Actualizar en `docs/desarrollo.md` la tabla de comprobaciones, los nombres `ci-ok` y `ci-dev-ok` y el archivo que las contiene; comprobar que coincide con la tabla de la decisión 1

## 2. Publicación tras la comprobación

- [x] 2.1 Crear `scripts/wait-check.ts` según la decisión 3; comprobar con `scripts/test/wait-check.test.ts` los escenarios «Comprobación correcta», «Comprobación con error» y «Comprobación sin terminar», además de los resultados `skipped` y `cancelled`, varios intentos y un fallo puntual de la consulta
- [x] 2.2 Hacer que `planRelease` rechace una versión anterior a la última publicada; comprobar en `release.test.ts` los escenarios «Versión anterior a la publicada» y «Repetir una publicación incompleta»
- [x] 2.3 Añadir a `publish.yml` `workflow_dispatch`, `preflight`, permisos por trabajo y `queue: max`, sin cambiar los pasos de `publicar`; comprobar en `release.test.ts` los escenarios «Relanzar a mano», «Lanzamiento desde otra rama» y «Varias publicaciones en espera», y que `publicar` depende de `preflight`
- [x] 2.4 Actualizar en `docs/desarrollo.md` la publicación, cómo relanzarla (primero la CI, después `publish`), la sincronización de `main` en `dev` de la decisión 7 y la vuelta a la protección anterior; comprobar que los comandos coinciden con los scripts y workflows

## 3. Fusión automática de Dependabot

Aprobado: decisión 1 de `proposal.md`.

- [x] 3.1 Crear `.github/workflows/dependabot-auto-merge.yml` según la decisión 5; comprobar en `dependabot.test.ts` los seis escenarios del requisito «Fusión automática de dependencias», y que se descarga `dev` y no la rama del PR
- [x] 3.2 Corregir el comentario inicial de `.github/dependabot.yml`, sin cambiar su configuración, y la sección «Dependencias» de `docs/desarrollo.md` con lo que se fusiona solo y lo que no; comprobar que los tests de `dependabot.test.ts` ya existentes siguen pasando

## 4. Reglas del proyecto y comprobación conjunta

- [x] 4.1 Actualizar «Git y publicación» de `AGENTS.md`: `ci-ok`, publicación tras la CI, sincronización de `main` en `dev` y fusión automática solo de npm menor y parche; comprobar que no contradice `docs/desarrollo.md` ni la spec
- [x] 4.2 Buscar referencias a `ci-main` y a los cinco checks requeridos fuera de `openspec/changes/archive/`; comprobar que solo quedan las que explican la vuelta atrás
- [x] 4.3 Ejecutar `npm run verify`, `npm run build` y `npm run smoke`; comprobar que terminan bien y que `git diff` no toca `apps/`, `e2e/`, `Dockerfile` ni `docker-compose.yml`

## 5. Estreno

Requiere a una persona: no abras el PR, cambies la protección ni fusiones sin su autorización expresa. Orden y comandos en «Migration Plan».

- [x] 5.1 Subir la versión con `npm run version:set -- 0.4.1`, o el parche siguiente a la última publicada; comprobar con `npm run version:check`
- [x] 5.2 Enviar a `dev` y abrir el PR a `main`; comprobar que el push da `ci-dev-ok` y que el PR ejecuta los cinco trabajos y `ci-ok`
- [x] 5.3 Antes de fusionar, sustituir los checks requeridos por `ci-ok`; comprobar con `npm run repo:check`
- [x] 5.4 Fusionar con commit de merge; comprobar que `publish` espera a `ci-ok` y que quedan las imágenes `0.4.1` y `latest` con el mismo contenido, la etiqueta y la release
- [x] 5.5 Relanzar `publish` a mano desde `main`; comprobar que termina bien sin duplicar la etiqueta ni la release
- [x] 5.6 Sincronizar `main` en `dev`; comprobar que `git rev-list --count origin/dev..origin/main` da 0

Resultado (28/12/2026): el estreno salió como `0.4.2`. La `0.4.1` (PR n.º 12) se fusionó, pero no se publicó: un test inestable de navegador dejó `ci-ok` en error y `publish` se detuvo sin construir nada. El PR n.º 13 corrigió el test. Al relanzar `publish` no se duplicaron la etiqueta ni la release; la imagen se volvió a construir y `0.4.2` y `latest` pasaron juntas al nuevo resultado.

## Workflow follow-up

- Al archivar, añadir el cambio a `docs/hoja-de-ruta.md`, marcar resueltas las mejoras técnicas 3 y 4 y anotar las decisiones aprobadas.
- Con el primer PR agrupado de npm posterior al estreno, comprobar que se fusiona solo y que `update-type` no llega vacío.
- Proponer aparte, si interesa, el escaneo diario de `latest` y la reconstrucción periódica de la imagen.
