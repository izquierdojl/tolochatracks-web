# Proposal

## Why

`tolocharadio` y `tolochahome` ya comparten un flujo de ramas, CI y publicación. `tolochatracks-web` se le parece mucho, pero publica sin comprobar el commit que resulta de fusionar en `main`, exige cinco comprobaciones sueltas en lugar de un resultado único y deja a mano todas las actualizaciones de dependencias. Además arrastra dos mejoras pendientes de la hoja de ruta sobre la publicación (la 3 y la 4) que el flujo común resuelve o agrava.

## Diferencias con el flujo común

Estado comprobado el 28/12/2026 en el repositorio y en GitHub, con la versión 0.4.0 publicada.

| Aspecto | Flujo común | `tolochatracks-web` hoy | Propuesta |
|---|---|---|---|
| Ramas | `dev` predeterminada, `main` producción | Igual | Conservar |
| CI en push a `main` | Sí | No: `ci.yml` solo reacciona al push a `dev` | **Adaptar** |
| Resultado único | `ci-ok`, único check requerido | Cinco checks requeridos, en dos workflows | **Adaptar**, con una corrección (ver `design.md`, decisión 2) |
| `publish` espera a la CI | Sí, hasta 10 min | No espera | **Adaptar**, con 20 min |
| Relanzar `publish` a mano | `workflow_dispatch` | Solo repitiendo la ejecución | **Adaptar** |
| Rechazar versiones anteriores a la última | Sí, en `release-plan` | No (mejora pendiente 3) | **Adaptar** |
| Fusiones seguidas en `main` | Una publicación en espera puede cancelarse | Igual (mejora pendiente 4) | **Mejorar** con una cola |
| Versión | `version:set`/`check` o `bump` | `version:set`/`check`; el check ya se exige en el PR | Conservar, sin `bump` |
| Imagen → etiqueta → release, idempotente | Sí | Sí | Conservar |
| Fusión automática de Dependabot | npm y Actions, minor y patch | Ninguna | **Adaptar** solo para npm |
| Protección de `main` | PR y `ci-ok`; administradores exentos | PR y cinco checks; incluye a administradores | **Adaptar** el check; conservar la inclusión de administradores |
| Omitir trabajos según los archivos | `dorny/paths-filter` | No se omite nada | Conservar |
| Omitir la calidad en el PR `dev` → `main` | Sí | No: el PR lo comprueba todo | Conservar |
| Sincronizar `main` → `dev` | Paso final documentado | Se hace a mano, sin documentar | **Documentar** |
| Etiquetas de imagen | Distintas en cada proyecto | `X.Y.Z` y `latest` | Conservar |

## What Changes

- La CI pasa a un solo workflow, que se ejecuta también al fusionar en `main`: calidad, MariaDB y navegador sobre el commit definitivo.
- Un trabajo final, `ci-ok`, resume las comprobaciones de `main` y pasa a ser el único check requerido. En `dev` el resumen se llama `ci-dev-ok`, para que nunca se confunda con el completo.
- `publish` espera a que `ci-ok` termine bien en ese commit, admite relanzarse a mano desde `main`, no cancela publicaciones en espera y rechaza versiones anteriores a la última publicada.
- Dependabot: las actualizaciones menores y de parche de npm se fusionan solas en `dev` si superan calidad, MariaDB y navegador. Las mayores y las de GitHub Actions, Docker y MariaDB siguen a mano.
- `repo:check`, los tests de `scripts/test/` y la documentación se ajustan al nuevo flujo, incluida la sincronización de `main` en `dev`.

**Se conserva sin cambios:** los tests con MariaDB y Playwright, `npm run smoke`, el escaneo con Trivy, `version.ts`, `release-plan.ts` en TypeScript, el Dockerfile y el esquema de etiquetas de imagen.

**Para quien ya usa la aplicación no cambia nada:** mismas imágenes, etiquetas, variables y comandos de actualización. No hay cambios en la API, la web ni la base de datos.

## Decisiones ya habladas

Vienen dadas en el encargo; no hay que volver a discutirlas:

- `dev` es la rama de integración y la predeterminada; `main` es producción y recibe PR desde `dev`.
- La versión se sube en `dev` antes del PR a `main`, y un check exige que supere a la última etiqueta `v*`.
- Al fusionar en `main`, `publish` espera a la CI; construye, escanea y prueba la imagen; la publica en GHCR, y crea la etiqueta y la release de forma idempotente.
- Dependabot abre sus PR en `dev`. Las versiones mayores y las dependencias no cubiertas se revisan a mano.
- Se conservan las comprobaciones propias de este proyecto y no se rompe a los usuarios actuales.

## Decisiones aprobadas

La persona responsable aprobó las cinco el 28/12/2026, con la opción recomendada. Quien implemente no debe cambiarlas por su cuenta. El cambio de protección y la fusión en `main` se autorizan aparte, en su momento.

| N.º | Decisión | Recomendación aplicada | Si se rechaza |
|---|---|---|---|
| 1 | Fusión automática de npm. Requiere una dependencia nueva de CI, la Action oficial `dependabot/fetch-metadata@v3`, y cambia una regla vigente de la spec («sin fusionarlas automáticamente») | Sí | Se retiran el grupo 3 de `tasks.md`, las condiciones de Dependabot en `ci.yml`, el requisito de fusión automática y el cambio en «Actualización semanal de dependencias» |
| 2 | Actualizaciones de GitHub Actions | A mano: el token de los workflows no puede modificar `.github/workflows/` | Haría falta un token personal guardado como secreto; sería otro cambio |
| 3 | Cambiar en GitHub los cinco checks requeridos por `ci-ok` | Sí, lo hace o autoriza una persona en el momento indicado en `design.md` | Se mantienen los cinco y se añade `ci-ok` |
| 4 | Administradores sujetos a la protección, al contrario que en los otros proyectos | Mantenerlos sujetos | Se cambia el requisito «Protección de main» |
| 5 | Versión con la que llega a `main` | `0.4.1` propia, para estrenar el flujo con una imagen funcionalmente igual | Sale con la siguiente versión funcional |

## Fuera de alcance

- Los workflows opcionales de la guía: reconstrucción periódica de la imagen por la base de Node y escaneo diario de `latest`. Son candidatos a otro cambio.
- `scripts/bump`, las etiquetas de imagen `node<versión>` o `v<mayor.menor>` y la imagen para ARM64.
- Tokens personales o GitHub Apps propias, y proteger `dev`.
- El [PR n.º 2](https://github.com/izquierdojl/tolochatracks-web/pull/2), que sube TypeScript a la versión 7: es una versión mayor y sigue a mano.
- Cambiar `tolocharadio`, `tolochahome` o la guía común.

## Conflictos

No hay cambios OpenSpec activos: los ocho existentes están archivados y no se tocan. `dev` y `main` apuntan al mismo commit (`49c8677`, `v0.4.0`) y no hay trabajo sin confirmar.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `integracion-continua`: cambian la protección de `main`, la publicación automática y la actualización de dependencias; se añaden el resultado único, la comprobación tras fusionar, la espera de la publicación, el orden de las publicaciones y la fusión automática.

## Impact

- **Workflows:** `ci.yml` absorbe `ci-main.yml`, que se elimina; `publish.yml` cambia; se añade `dependabot-auto-merge.yml`; en `dependabot.yml` solo cambia el comentario.
- **Scripts:** `release-plan.ts` y `repo-check.ts` cambian; se añade `wait-check.ts`. También sus tests.
- **Documentación:** `AGENTS.md`, `docs/desarrollo.md` y `docs/hoja-de-ruta.md`. `README.md`, `docs/instalacion.md` y `openspec/config.yaml` no necesitan cambios.
- **GitHub:** los checks requeridos de `main`, con aprobación de una persona.
- **Tiempo:** la publicación tarda unos 3 o 4 minutos más, lo que dura la CI de `main`; hoy tarda unos 2 y medio.
- **Dependencias npm:** ninguna nueva.
