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

## Base de datos de pruebas

`docker-compose.test.yml` levanta MariaDB 12.3 sin volumen, en `127.0.0.1:3307` y con la contraseña de administrador `test`. Cada test crea su propia base de datos y la borra al terminar.

```sh
npm run test:db:up
npm run test:integration
npm run test:db:down
```

Los tests de navegador (`npm run test:e2e`) usan la misma MariaDB: sirven la web con la aplicación real sobre una base de datos temporal que se borra al parar.

Se puede usar otro servidor con `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER` y `TEST_DB_PASSWORD`. Para cambiar el puerto del contenedor, define `TEST_DB_PORT`.

## Migraciones

El esquema solo cambia con migraciones. Se aplican solas al arrancar, en el orden alfabético de su nombre.

1. Crea un archivo en `apps/api/src/db/migrations/`, con el número siguiente al último: `0003_crear_rutas.ts`.
2. Escribe `up` y su reversión `down`:

   ```ts
   import type { Kysely } from "kysely";
   import type { Migration } from "kysely/migration";

   export const crearRutas: Migration = {
     async up(db: Kysely<unknown>) {
       await db.schema.createTable("rutas").addColumn("id", "integer", (col) => col.primaryKey()).execute();
     },
     async down(db: Kysely<unknown>) {
       await db.schema.dropTable("rutas").execute();
     },
   };
   ```

3. Regístrala en `apps/api/src/db/migrations/index.ts`:

   ```ts
   import { crearRutas } from "./0003_crear_rutas.ts";

   export const migrations: Record<string, Migration> = {
     "0003_crear_rutas": crearRutas,
   };
   ```

Reglas:

- **Un único cambio de esquema por migración.** MariaDB confirma cada uno por separado y una migración fallida puede quedar a medias. Los cambios de datos van en otra.
- No modifiques una migración ya publicada; crea otra.
- Es MariaDB, no MySQL: pruébala contra MariaDB.
- Las migraciones destructivas necesitan la aprobación de una persona.

## Ramas y comprobaciones

- `dev` es la rama de integración y la predeterminada.
- `main` solo recibe PR desde `dev`. Se fusiona con commit de merge, sin aplastar, para que las ramas no diverjan. La fusión la decide una persona.

| Comprobación | Envío a `dev` y PR a `dev` | PR a `main` |
|---|---|---|
| `calidad`: auditoría, tipos, lint, tests unitarios y build | Sí | Sí |
| `integracion`: tests con MariaDB | No | Sí |
| `navegador`: Playwright | No | Sí |
| `imagen`: construir, arrancar y escanear | No | Sí |
| `version`: versión superior a la publicada | No | Sí |

`calidad` está en `.github/workflows/ci.yml` y las otras cuatro en `ci-main.yml`.

## Publicación

1. En `dev`, sube la versión con `npm run version:set -- X.Y.Z` y confirma el cambio.
2. Abre el PR de `dev` a `main` y espera a las cinco comprobaciones.
3. Al fusionarlo, `publish.yml` publica `ghcr.io/izquierdojl/tolochatracks-web` con `X.Y.Z` y `latest`, y crea la etiqueta `vX.Y.Z` y la release.

Si la publicación falla a medias, vuelve a ejecutar ese mismo trabajo: completa lo que falta. Si la etiqueta ya existe en otro commit, hay que subir la versión.

Tras la primera publicación, comprueba que el paquete de GHCR es público; si no, cámbialo en los ajustes del paquete.

## Dependencias

Dependabot propone actualizaciones los lunes, con PR a `dev`. No se fusionan solas. Las dependencias nuevas necesitan la aprobación de una persona.

## Si la protección de main bloquea una urgencia

La protección también se aplica a los administradores. Solo si no hay otra salida:

1. En GitHub, **Settings → Branches**, edita la regla de `main` y quita lo que bloquea.
2. Haz el cambio mínimo mediante un PR.
3. Restaura la regla enseguida y compruébala con `npm run repo:check`.
