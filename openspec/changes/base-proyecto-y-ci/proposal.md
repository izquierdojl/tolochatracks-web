# Proposal

## Why

TolochaTracks guarda hoy las rutas GPS solo en el móvil. TolochaTracks-web dará a cada persona un sitio propio y autoalojado donde archivarlas, consultarlas y analizarlas, con una API que la app Flutter podrá usar más adelante.

El repositorio está vacío. Antes de añadir funciones hace falta una base que arranque, se pruebe y se publique siempre igual.

## What Changes

- Monorepo TypeScript con una API y una web mínimas que se sirven juntas.
- API en `/api/v1` con estado del servicio, formato de error único y documentación OpenAPI.
- Web con la identidad visual de Tolocha (pinos, ocre y musgo), tema claro y oscuro, y adaptada al móvil.
- Conexión a MariaDB y sistema de migraciones reversibles, todavía sin tablas de negocio.
- Imagen Docker única y `docker-compose` con la aplicación y MariaDB.
- Repositorio público `izquierdojl/tolochatracks-web` con las ramas `main` (protegida, solo PR) y `dev` (integración y rama predeterminada).
- CI mínima en `dev`, CI completa en los PR a `main` y publicación de la imagen en cada merge a `main`.
- Dependabot semanal para npm, GitHub Actions y Docker, con alertas de seguridad activas.

Fuera de este cambio: cuentas, rutas, importación, mapas, gráficas y estadísticas.

## Capabilities

### New Capabilities

- `api-publica`: contrato común de la API: versión, estado del servicio, errores y documentación.
- `aplicacion-web`: estructura visual de la web: identidad, tema, adaptación a pantallas y estados generales.
- `persistencia`: conexión con MariaDB y evolución reversible del esquema.
- `despliegue`: imagen Docker, `docker-compose`, configuración y conservación de los datos.
- `integracion-continua`: ramas, comprobaciones obligatorias, publicación de imágenes y actualización de dependencias.

### Modified Capabilities

Ninguna: el proyecto no tiene specs previas.

## Impact

- **Código:** `apps/api`, `apps/web`, `e2e`, `scripts`, `docs`, `.github`, `Dockerfile` y `docker-compose.yml`, todos nuevos.
- **Sistemas externos:** se crean un repositorio público en GitHub y un paquete de imágenes en GHCR. Los archivos SDD actuales (`.agents`, `.claude`, `.opencode`, `openspec` y otros) pasarán a ser públicos.
- **Dependencias de ejecución de la API:** `express`, `kysely`, `mysql2`, `zod` y `swagger-ui-dist`.
- **Dependencias de ejecución de la web:** `react`, `react-dom`, `react-router-dom`, `@tanstack/react-query` y `lucide-react`.
- **Dependencias de desarrollo:** `typescript`, `tsx`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vitest`, `supertest`, `@playwright/test`, `eslint` con sus complementos de TypeScript y React, `yaml`, `concurrently` y los tipos necesarios.
- **Aprobación:** revisar esta propuesta incluye aprobar esas dependencias. Leaflet y Recharts ya están acordadas, pero se añadirán cuando se usen.

## Hoja de ruta y decisiones acordadas

Este cambio es el primero de cinco. Se registran aquí las decisiones tomadas en la exploración para que las propuestas siguientes partan de ellas.

| Orden | Cambio | Contenido |
|---|---|---|
| 1 | `base-proyecto-y-ci` | Este cambio. |
| 2 | `cuentas-y-acceso` | Primer administrador, sesiones, gestión de cuentas y preferencias. |
| 3 | `importacion-y-calculos` | JSON y GPX, repetidas, originales y cálculos. |
| 4 | `historial-y-detalle` | Lista, calendario, mapa, gráficas, parciales, edición, descargas y papelera. |
| 5 | `panel-estadisticas` | Evolución, reparto por actividad y récords. |

**Cuentas**
- Varias cuentas; cada persona ve solo sus rutas.
- Las cuentas las crea un administrador, que no ve las rutas ajenas en la aplicación. No hay registro público.
- El primer administrador se define en la configuración de Docker.
- La contraseña que asigna el administrador es temporal y se cambia al entrar. Se limitan los intentos fallidos.
- Desactivar una cuenta conserva sus rutas; eliminarla las borra y exige escribir su correo. Siempre queda un administrador activo.
- Zona horaria `Europe/Madrid` por defecto, modificable por cuenta; decide el día de cada ruta.

**Importación**
- Solo archivos, en JSON de TolochaTracks y GPX, a través de la misma API que usará Flutter.
- Máximo de 25 MB por archivo y 50 archivos por subida. Cada archivo se procesa por separado.
- Un GPX sin fechas se rechaza. Los puntos sueltos sin hora se descartan con aviso.
- Se rechazan los JSON de rutas sin finalizar y los de formato posterior al 3.
- Cada track de un GPX es una ruta. La actividad se deduce del archivo y, si no se reconoce, es «Otras».
- En GPX hay pausa en cada cambio de segmento o hueco de más de 60 segundos; el tiempo activo es la suma de los tramos.
- Las rutas repetidas se omiten con aviso y opción de reemplazar. Reemplazar conserva nombre, notas y etiquetas.
- Se detectan por identificador en JSON, y por hora de inicio y trazado coincidente en GPX o entre GPX y JSON.
- Si llegan el JSON y el GPX de la misma ruta, se usa el JSON.
- Se guardan todos los puntos y el archivo original comprimido en MariaDB. Los filtros de calidad se aplican solo al calcular.

**Rutas**
- Actividad, nombre, notas y etiquetas propias de cada cuenta.
- Historial en lista y calendario; el detalle cubre como mínimo lo que muestra la app Flutter.
- Descarga en GPX, en JSON y del archivo original.
- Papelera de 30 días con restauración. Volver a subir una ruta de la papelera ofrece restaurarla.
- Mapas de OpenStreetMap, OpenTopoMap y CyclOSM, y la opción «Sin mapas».
- App y web deben dar las mismas cifras para los mismos datos. Se comprobará con rutas de prueba calculadas por el código Dart.

**Fuera de la primera versión:** sincronización con Flutter, rutas compartidas, alta manual, planificador, mapa conjunto, fotos, equipamiento y formatos FIT, TCX y KML.
