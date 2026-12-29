# Desarrollo

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | API y web con recarga. Lee `.env` en la raíz, si existe |
| `npm run verify` | Tipos, estilo y tests unitarios |
| `npm run build` | Compila la API y la web |
| `npm run test:db:up` | Arranca la MariaDB de pruebas |
| `npm run test:integration` | Tests contra MariaDB |
| `npm run test:db:down` | Para la MariaDB de pruebas y borra sus datos |
| `npm run test:e2e` | Compila y ejecuta los tests de navegador. Necesita la MariaDB de pruebas |
| `npm run smoke` | Construye la imagen y la comprueba con Docker Compose |
| `npm run migrate:revert -- --confirmar` | Revierte la última migración |
| `npm run reset-admin -- correo@example.org` | Asigna una contraseña temporal a un administrador |
| `npm run version:set -- X.Y.Z` | Cambia la versión en todos los paquetes |
| `npm run version:check` | Comprueba que la versión supera a la publicada |
| `npm run repo:check` | Comprueba la configuración del repositorio en GitHub |
| `npm run reference:update -- <carpeta de la app>` | Regenera las cifras de referencia con el código de la app. Necesita Flutter |

## Base de datos de pruebas

`docker-compose.test.yml` levanta MariaDB 12.3 sin volumen, en `127.0.0.1:3307` y con la contraseña de administrador `test`. Cada test crea su propia base de datos y la borra al terminar.

```sh
npm run test:db:up
npm run test:integration
npm run test:db:down
```

Los archivos de integración se ejecutan de cuatro en cuatro. Los que cambian el servidor de MariaDB o miden tiempos van al final, de uno en uno: están en la lista `SERIAL` de `vitest.config.ts`.

Para ejecutar solo una parte, añade un trozo del nombre del archivo:

```sh
npm run test:integration -- accessor
npm run test:e2e -- accesorios
```

Los tests de navegador (`npm run test:e2e`) usan la misma MariaDB: sirven la web con la aplicación real sobre una base de datos temporal que se borra al parar.

Se puede usar otro servidor con `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER` y `TEST_DB_PASSWORD`. Para cambiar el puerto del contenedor, define `TEST_DB_PORT`.

## Migraciones

El esquema solo cambia con migraciones. Se aplican solas al arrancar, en el orden alfabético de su nombre.

1. Crea un archivo en `apps/api/src/db/migrations/`, con el número siguiente al último: `0012_crear_avisos.ts`.
2. Escribe `up` y su reversión `down`:

   ```ts
   import type { Kysely } from "kysely";
   import type { Migration } from "kysely/migration";

   export const crearAvisos: Migration = {
     async up(db: Kysely<unknown>) {
       await db.schema.createTable("avisos").addColumn("id", "integer", (col) => col.primaryKey()).execute();
     },
     async down(db: Kysely<unknown>) {
       await db.schema.dropTable("avisos").execute();
     },
   };
   ```

3. Regístrala en `apps/api/src/db/migrations/index.ts`:

   ```ts
   import { crearAvisos } from "./0012_crear_avisos.ts";

   export const migrations: Record<string, Migration> = {
     // ...las anteriores, y:
     "0012_crear_avisos": crearAvisos,
   };
   ```

Reglas:

- **Un único cambio de esquema por migración.** MariaDB confirma cada uno por separado y una migración fallida puede quedar a medias. Los cambios de datos van en otra.
- No modifiques una migración ya publicada; crea otra.
- Es MariaDB, no MySQL: pruébala contra MariaDB.
- Las migraciones destructivas necesitan la aprobación de una persona.

## Cifras de referencia

Los cálculos de `apps/api/src/calculations/` son una traducción de `lib/core/calculos/calculos_ruta.dart` de la [app](https://github.com/izquierdojl/tolochatracks), y deben dar las mismas cifras. Como el código Dart importa Flutter, no se ejecuta en la CI: sus resultados para unas rutas ficticias están guardados en `apps/api/test/fixtures/reference/`, con la versión y el commit de la app en `app.json`, y `npm test` los compara con los de la web.

Para regenerarlos necesitas Flutter y una copia del repositorio de la app que tenga el commit fijado:

```sh
npm run reference:update -- ../tolochatracks
```

El script clona esa copia en una carpeta temporal, sin modificarla. Las rutas salen de `scripts/reference/routes.ts`, con una semilla fija: repetirlo no cambia los archivos. No uses rutas reales ni copies los archivos de prueba de la app.

Si la app cambia sus cálculos:

1. Actualiza `APP` (versión y commit) en `scripts/reference/update.ts`.
2. Regenera las referencias y ejecuta `npm test`: fallará lo que haya cambiado.
3. Traslada el cambio a `apps/api/src/calculations/` hasta que coincidan.
4. Sube `CALCULATION_VERSION` en `statistics.ts`. Las rutas guardadas conservan la versión con la que se calculó su resumen; recalcularlas requiere otro cambio.

Si cambian las reglas de lectura (`sesion.dart` o `punto_ruta.dart`), revisa también `apps/api/src/imports/`.

## Ramas y comprobaciones

- `dev` es la rama de integración y la predeterminada.
- `main` solo recibe PR desde `dev`. Se fusiona con commit de merge, sin aplastar, para que las ramas no diverjan. La fusión la decide una persona.

| Trabajo | Envío a `dev` y PR a `dev` | PR de Dependabot a `dev` | PR a `main` | Envío a `main` |
|---|---|---|---|---|
| `calidad`: auditoría, tipos, lint, tests unitarios y build | Sí | Sí | Sí | Sí |
| `integracion`: tests con MariaDB | No | Sí | Sí | Sí |
| `navegador`: Playwright | No | Sí | Sí | Sí |
| `imagen`: construir, arrancar y escanear | No | No | Sí | No: la construye y prueba `publish` |
| `version`: versión superior a la publicada | No | No | Sí | No: tras crear la etiqueta fallaría al repetirse |

Los cinco trabajos están en `.github/workflows/ci.yml`. Al terminar, el trabajo `ci-ok` recoge su resultado en `main` y `ci-dev-ok` en `dev`. `ci-ok` es el único check requerido en `main`; solo da por bueno el commit si todas las comprobaciones exigidas en ese caso se han ejecutado y han terminado bien.

## Publicación

1. En `dev`, sube la versión con `npm run version:set -- X.Y.Z` y confirma el cambio.
2. Abre el PR de `dev` a `main` y espera a que `ci-ok` termine bien.
3. Al fusionarlo, `publish.yml` espera hasta 20 minutos a que `ci-ok` termine bien en el commit de `main`; después construye, arranca y escanea la imagen, la publica en `ghcr.io/izquierdojl/tolochatracks-web` con `X.Y.Z` y `latest`, y crea la etiqueta `vX.Y.Z` y la release. Si la comprobación falla o se agota la espera, no construye la imagen.

También se puede lanzar a mano desde `main`:

```sh
gh workflow run publish.yml --ref main
```

Lanzarlo desde otra rama termina con error sin construir ni publicar nada. Las publicaciones se ejecutan de una en una y las que esperan no se cancelan. Antes de construir se rechaza una versión anterior a la última publicada, indicando ambas; `latest` no retrocede.

Si la publicación falla a medias, vuelve a ejecutar `publish` desde `main`: completa lo que falta. Primero hay que tener `ci-ok` terminado correctamente en ese commit; si no, repite antes la CI del commit afectado. Si la etiqueta ya existe en otro commit, hay que subir la versión.

Tras la primera publicación, comprueba que el paquete de GHCR es público; si no, cámbialo en los ajustes del paquete.

### Sincronizar `main` en `dev`

Tras publicar, y con el árbol limpio:

```sh
git switch dev
git pull --ff-only
git fetch origin
git merge origin/main
git push origin dev
```

Si `dev` no ha avanzado, es un avance rápido; si ha avanzado, crea un commit de fusión. No se automatiza: un envío con `GITHUB_TOKEN` no lanzaría la CI de `dev`.

## Dependencias

Dependabot propone actualizaciones los lunes, con PR a `dev`. Los PR de npm con actualizaciones menores o de parche se fusionan solos en `dev` cuando superan `calidad`, `integracion` y `navegador` (`dependabot-auto-merge.yml`). Quedan abiertos para que los revise una persona los de versión mayor, los que no indican el tipo de alguna actualización, los que tienen commits ajenos a Dependabot y los de GitHub Actions, Docker y MariaDB. Las dependencias nuevas necesitan la aprobación de una persona.

## Si la protección de main bloquea una urgencia

La protección también se aplica a los administradores. Solo si no hay otra salida:

1. En GitHub, **Settings → Branches**, edita la regla de `main` y quita lo que bloquea.
2. Haz el cambio mínimo mediante un PR.
3. Restaura la regla enseguida y compruébala con `npm run repo:check`.

## Volver al flujo anterior

Si hay que volver al flujo con `ci-main.yml` y cinco comprobaciones requeridas:

1. Restaura en la protección de `main` los cinco checks: `calidad`, `integracion`, `navegador`, `imagen` y `version`.
2. Revierte el cambio en `dev` y abre el PR a `main`.

En el orden contrario, el PR quedaría bloqueado esperando un `ci-ok` que ya no existe. Para detener solo la fusión automática de Dependabot, desactiva su workflow en GitHub. Las imágenes publicadas no se ven afectadas.
