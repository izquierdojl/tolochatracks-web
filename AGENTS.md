# AGENTS.md: TolochaTracks-web

Reglas del proyecto para personas y agentes. Responde en español. Si una petición contradice este documento o una spec, para y consulta.

## Objetivo

TolochaTracks-web es una aplicación autoalojada, con API y web, para archivar, consultar y analizar rutas GPS. La usan varias personas con cuentas privadas: cada una ve solo sus rutas.

Complementa a la app Android [TolochaTracks](https://github.com/izquierdojl/tolochatracks), que graba las rutas y las exporta en GPX y JSON. La web debe mostrar como mínimo lo que ya muestra la app. La app ya envía rutas a `POST /importaciones` desde su versión 0.14.0; lo que no está en el alcance son las carpetas vigiladas, los tokens de API u otras formas nuevas de importar.

El nombre viene de la sierra de Tolocha, en el Bajo Aragón. Los montes y los pinos inspiran la imagen.

## Forma de trabajo

Los cambios siguen OpenSpec: las specs vigentes están en `openspec/specs/` y los cambios en curso en `openspec/changes/`.

1. `/os-explore` y `/os-propose`: aclarar y escribir la propuesta.
2. Una persona revisa la propuesta.
3. `/os-apply` y `/os-verify`: implementar y verificar.
4. Una persona lee el informe de verificación.
5. `/os-archive`: archivar el cambio.

- No implementes nada sin un cambio aprobado ni reduzcas el alcance de una spec. Si algo es ambiguo, pregunta.
- Los retoques mínimos de un cambio en curso, como un texto o un dato que se muestra, los hace el agente principal, sin subagente ni otra verificación completa. Si cambian lo que dice la spec, actualízala también.
- Las restricciones para los documentos están en `openspec/config.yaml`. Los modelos de cada fase, en `sdd.config.yaml` (aplicar con `sdd sync`).
- Las tareas planeadas y su estado están en `docs/hoja-de-ruta.md`, que enlaza las decisiones de producto acordadas. Lee ambas antes de proponer un cambio y actualiza ese documento al archivarlo.

Requieren aprobación de una persona: dependencias nuevas, cambios de autenticación, migraciones destructivas y cambios en la configuración de GitHub.

## Stack

| Parte | Decisión |
|---|---|
| Base | Node.js 26 LTS, TypeScript strict, npm workspaces |
| API | Express 5, Zod, OpenAPI 3.1 generado desde los esquemas |
| Datos | MariaDB 12.3 LTS, Kysely, `mysql2` |
| Web | React, Vite, Tailwind CSS 4; Leaflet para mapas y Recharts para gráficas |
| Tests | Vitest, Supertest y Playwright |
| Despliegue | Una imagen Docker con API y web, y MariaDB con `docker compose` |

No cambies estas piezas sin decisión explícita y sin actualizar este documento.

## Estructura

```text
apps/api/   API y servidor de la web
apps/web/   interfaz
e2e/        tests de navegador
scripts/    versiones y comprobaciones
docs/       guías
```

- La lógica de negocio vive en funciones o servicios comprobables, no en los controladores ni en los componentes.
- La web usa la misma API pública que usará la app: sin atajos ni acceso propio a los datos.

## Datos y privacidad

- Las rutas son datos personales: revelan domicilios y horarios. Toda consulta de datos de una cuenta filtra por su propietario, y cada operación tiene un test que comprueba que otra cuenta no accede.
- El administrador gestiona cuentas, pero la aplicación no le muestra rutas ajenas.
- No registres contraseñas, tokens, coordenadas ni contenido de archivos.
- Sin telemetría ni recursos de terceros. La única excepción son las teselas del mapa, que se pueden desactivar.
- No uses rutas reales en tests ni en ejemplos: el repositorio es público. Genera recorridos ficticios.

## Base de datos

- Es MariaDB, no MySQL: no uses sintaxis exclusiva de MySQL y prueba contra MariaDB real.
- El esquema cambia solo con migraciones que incluyen `up` y `down`, con un único cambio de esquema en cada una.
- No modifiques una migración ya publicada; crea otra.
- Guarda los instantes en UTC. La zona horaria de la cuenta se aplica al mostrar y al agrupar por días.

## Cálculos de rutas

- Unidades internas: metros, segundos y metros por segundo. Se convierten solo al mostrar.
- La referencia es `lib/core/calculos/calculos_ruta.dart` de la app. Para los mismos datos, app y web deben dar las mismas cifras.
- Se guardan todos los puntos. Los filtros de calidad se aplican al calcular, nunca al importar.

## Interfaz

- Textos en español, tema claro y oscuro, y uso correcto desde 360 píxeles de ancho.
- Usa las variables de color del tema, nunca colores sueltos en los componentes.
- Cada pantalla contempla los estados de carga, vacío y error, y se puede manejar con teclado.

## Tests

- Son obligatorios. Cada escenario de una spec tiene al menos un test, con el nombre del escenario en el suyo.
- Al corregir un error, añade antes un test que lo reproduzca.
- No desactives ni relajes un test para que pase la CI.
- Al terminar una tarea o un ajuste, ejecuta `npm run verify` y solo los tests de integración y de navegador afectados, por ejemplo `npm run test:integration -- accessor` o `npm run test:e2e -- accesorios`. Si dudas de a qué afecta, o tocas algo común como el esquema, la sesión o los componentes compartidos, ejecuta la batería completa.
- La batería completa (`verify`, `test:integration` y `test:e2e`) se ejecuta una vez con el código definitivo, antes de archivar. Si después cambia el código, se repite lo afectado.
- Un test de integración que cambie el servidor de MariaDB o mida tiempos va en la lista `SERIAL` de `vitest.config.ts`. Los demás se ejecutan en paralelo.
- Informa de lo que no hayas podido comprobar.

Estos comandos los crea el cambio `base-proyecto-y-ci`.

## Git y publicación

- `dev` es la rama de integración y la predeterminada: todo va ahí salvo que se indique otra cosa. En cada cambio, la persona responsable decide si se usa una rama nueva.
- `main` está protegida: solo recibe PR con `ci-ok` superado y cada fusión publica la imagen Docker después de esperar a `ci-ok`. La fusión la decide una persona.
- Un PR a `main` sube la versión y ejecuta la CI completa; `ci-ok` resume el resultado. Un envío a `dev` pasa la CI mínima y su resumen es `ci-dev-ok`.
- Tras publicar, sincroniza `main` en `dev` con el procedimiento de `docs/desarrollo.md`.
- Dependabot: solo las actualizaciones de npm de versión menor o parche se fusionan solas en `dev` tras superar la CI; las mayores y las de GitHub Actions, Docker y MariaDB se revisan a mano.
- Nunca fuerces envíos a `main` ni a `dev`, ni te saltes las comprobaciones.
- Commits en español con el formato `tipo: descripción`, por ejemplo `feat: añade el calendario de rutas`.
- No subas `.env`, contraseñas ni datos personales.
