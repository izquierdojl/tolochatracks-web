# Design

## Context

La motivación y el alcance están en `proposal.md`. Condicionan el diseño:

- El repositorio no tiene commits ni remoto. GitHub no puede proteger `main` hasta que exista.
- `tolocharadio` resuelve problemas parecidos y sirve de referencia para la estructura, los estilos y los workflows. Usa SQLite, Drizzle y publicación por etiquetas, que aquí no se aplican.
- A 27/12/2026, las versiones LTS son Node 26 y MariaDB 12.3.
- La spec exige migraciones reversibles y un test por escenario.

## Goals / Non-Goals

**Goals:**

- Que un clon limpio arranque con Docker sin pasos ocultos.
- Que los cambios siguientes solo añadan módulos, sin rehacer la estructura.
- Que `main` equivalga siempre a la última imagen publicada.

**Non-Goals:**

- Gestionar HTTPS: corresponde al proxy inverso de cada instalación.
- Repartir la aplicación en varias réplicas.
- Reconstruir periódicamente imágenes ya publicadas.

## Decisions

### 1. Monorepo con npm workspaces y un solo servicio

```text
tolochatracks-web/
  apps/api/     Express 5, Kysely, Zod
  apps/web/     React, Vite, Tailwind 4
  e2e/          Playwright
  scripts/      version y comprobaciones del repositorio
  docs/
```

En producción, Express sirve la API y los archivos de la web desde el mismo origen. En desarrollo, Vite redirige `/api` a la API.

- **Por qué:** es la estructura ya conocida de `tolocharadio`, evita CORS y se despliega con una sola imagen.
- **Alternativas:** Next.js ataría la API a la web. Dos imágenes añadirían piezas sin beneficio a esta escala.

### 2. Kysely con `mysql2` y migraciones con `up` y `down`

Las migraciones se registran en un índice TypeScript, no leyendo una carpeta. Así funcionan igual en desarrollo y compiladas, y el índice puede estar vacío en este cambio.

- **Por qué:** Kysely define ambas direcciones en cada migración y bloquea las ejecuciones simultáneas. La documentación consultada de Drizzle solo describe migraciones hacia delante.
- **Compatibilidad:** se usa el dialecto MySQL de Kysely. No consta compatibilidad explícita con MariaDB, así que los tests de integración usan MariaDB real.
- **Pruebas:** este cambio no crea tablas de negocio. El mecanismo se prueba con migraciones que solo existen en los tests.

MariaDB confirma cada cambio de esquema por separado: una migración fallida puede quedar a medias. Cada migración hará **un único cambio de esquema**, y los cambios de datos irán en otra.

### 3. Migraciones al arrancar, reversión manual

La aplicación espera a MariaDB con un límite de 60 segundos, aplica lo pendiente y solo entonces atiende peticiones. Si algo falla, termina con error. La reversión es un comando que exige `--confirmar`, porque puede borrar datos.

- **Alternativa:** un contenedor aparte para migrar. Es más explícito, pero complica el uso doméstico.

### 4. Contratos con Zod y OpenAPI generado

Los esquemas Zod validan las peticiones y producen el documento OpenAPI 3.1 mediante su conversión a JSON Schema.

- **Por qué:** el documento de `tolocharadio` se escribe a mano y ocupa más de 100 KB; aquí habría dos fuentes que mantener. Un test comprobará que toda ruta de la API está documentada.

Los errores usan siempre esta forma:

```json
{ "error": { "code": "NOT_FOUND", "message": "Recurso no encontrado", "details": [] } }
```

### 5. Identidad visual compartida

Se toma la paleta `pine`, `ochre` y `moss` de `tolocharadio`, casi idéntica a la de la app, con variables semánticas por tema. El emblema parte del icono de la app Flutter y la cabecera dibuja la sierra y sus pinos en SVG. Se usan las fuentes del sistema, sin peticiones a terceros.

La preferencia de tema se guarda en el navegador. `cuentas-y-acceso` podrá asociarla a la cuenta.

### 6. Imagen sin privilegios y configuración validada

- Construcción en varias etapas sobre `node:26-alpine`; se ejecuta con el usuario `node` y sin `npm`.
- Los datos están solo en MariaDB, por lo que la aplicación no necesita volumen propio.
- MariaDB usa `mariadb:12.3` con volumen con nombre y sin puerto publicado.
- La aplicación publica su puerto solo en `127.0.0.1` por defecto.
- Las variables se validan con Zod al arrancar. Los errores nombran la variable, nunca su valor.

### 7. Ramas y comprobaciones

```text
 rama opcional --PR--> dev --PR--> main --> imagen + etiqueta + release
                        |           |
                    CI mínima   CI completa
```

| Trabajo | Push a `dev` y PR a `dev` | PR a `main` |
|---|---|---|
| `calidad`: auditoría, tipos, lint, tests unitarios y build | Sí | Sí |
| `integracion`: tests con MariaDB | No | Sí |
| `navegador`: Playwright | No | Sí |
| `imagen`: construir, arrancar y escanear | No | Sí |
| `version`: versión superior a la publicada | No | Sí |

- **`dev` como rama predeterminada.** GitHub envía las actualizaciones de seguridad de Dependabot siempre a la rama predeterminada, aunque se configure otra. Si fuera `main`, esos PR saltarían la integración. A cambio, la portada pública del repositorio muestra `dev`.
- **Protección de `main`.** Exige PR y los cinco trabajos, incluye a administradores, y prohíbe forzar y borrar. No exige aprobaciones, porque GitHub no permite aprobar un PR propio.
- **Fusión de `dev` en `main` con commit de merge.** Aplastar los commits haría divergir ambas ramas.
- **No se exige que `dev` contenga el último commit de merge de `main`**, para no obligar a una fusión inversa en cada publicación.

### 8. Publicación en cada merge a `main`

La versión vive en el `package.json` raíz y un script la propaga a los workspaces. El workflow de publicación:

1. Lee la versión y falla si su etiqueta ya existe en otro commit.
2. Construye, arranca y escanea la imagen.
3. Publica `X.Y.Z` y `latest` en GHCR.
4. Crea la etiqueta `vX.Y.Z` y la release de GitHub.

Las publicaciones se ejecutan de una en una. Repetir una que falló a medias es seguro, porque el paso 1 admite la etiqueta si apunta al mismo commit.

### 9. Dependabot

Revisión semanal, lunes a las 06:00 de Madrid, para npm, GitHub Actions, Docker y Docker Compose. Agrupa versiones menores y parches. No hay fusión automática. Se ignoran los saltos mayores de Node, y los mayores y menores de MariaDB, para no abandonar la línea LTS sin decidirlo.

### 10. Un test por escenario

| Ámbito | Herramienta |
|---|---|
| Lógica, configuración y API sin base de datos | Vitest y Supertest |
| Migraciones y estado con base de datos | Vitest contra MariaDB |
| Interfaz | Playwright |
| Imagen y Compose | Script de humo |
| Workflows y Dependabot | Vitest leyendo los YAML |
| Ajustes de GitHub | Script de solo lectura con `gh` |

El nombre de cada test incluye el del escenario que cubre, para poder comprobar la correspondencia.

## Risks / Trade-offs

- [Kysely o `mysql2` generan SQL que MariaDB no acepta] → Tests de integración con la misma versión de MariaDB que el despliegue.
- [Una migración falla a medias] → Un cambio de esquema por migración y copia de seguridad documentada antes de actualizar.
- [La CI de `dev` no detecta fallos de MariaDB o de interfaz] → Se detectan en el PR a `main`; los mismos tests se pueden ejecutar en local.
- [Una vulnerabilidad nueva bloquea una publicación] → El escaneo solo falla con gravedad alta o crítica y corrección disponible.
- [Los archivos SDD se hacen públicos] → Revisión de secretos y rutas personales antes del primer push.
- [La protección incluye al administrador y puede bloquear una urgencia] → Se puede retirar a mano en GitHub; el procedimiento se documenta.
- [El paquete de GHCR puede crearse como privado] → Se comprueba tras la primera publicación y, si hace falta, se cambia a mano.

## Migration Plan

1. Revisar que no haya secretos en los archivos existentes.
2. Hacer el primer commit en `main` con los archivos SDD y crear `dev` a partir de él.
3. Crear el repositorio público, subir ambas ramas y marcar `dev` como predeterminada.
4. Implementar en `dev` hasta tener la CI en verde.
5. Proteger `main` cuando los cinco trabajos existan y antes de abrir el primer PR.
6. Abrir el PR a `main` con la versión `0.1.0`; al fusionarlo se publica la primera imagen.

**Vuelta atrás:** desplegar la imagen con la versión anterior. Si la nueva aplicó migraciones, se revierten antes con el comando de la versión nueva.

## Open Questions

- ¿Hace falta imagen para ARM64, por ejemplo para una Raspberry Pi? Se empieza solo con AMD64; añadirla después no cambia las specs.
