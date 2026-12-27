# TolochaTracks-web

Aplicación libre y autoalojada, con API y web, para archivar, consultar y analizar rutas GPS. Complementa a la app Android [TolochaTracks](https://github.com/izquierdojl/tolochatracks). El nombre viene de la sierra de Tolocha, en el Bajo Aragón.

## Estado

En construcción. Está la base: API con estado del servicio y documentación, web con la identidad y los temas, conexión con MariaDB, migraciones reversibles e imagen Docker. **Todavía no hay cuentas, rutas, mapas ni estadísticas.**

## Instalación

Con Docker Compose. Sigue la [guía de instalación](docs/instalacion.md).

## Desarrollo local

Necesitas Node.js 26 (ver `.nvmrc`) y Docker.

```sh
npm ci
npm run test:db:up
docker compose -f docker-compose.test.yml exec db mariadb -u root -ptest -e "CREATE DATABASE IF NOT EXISTS tolochatracks_dev"
DB_HOST=127.0.0.1 DB_PORT=3307 DB_NAME=tolochatracks_dev DB_USER=root DB_PASSWORD=test npm run dev
```

La web queda en `http://localhost:5173` y la API en `http://localhost:3000/api/v1`. El ejemplo usa la MariaDB desechable de los tests.

Antes de enviar cambios:

```sh
npm run verify
npm run test:integration
npx playwright install chromium   # solo la primera vez
npm run test:e2e
```

Las ramas, las comprobaciones, la publicación y las migraciones están en la [guía de desarrollo](docs/desarrollo.md).

Lo que está planeado se sigue en la [hoja de ruta](docs/hoja-de-ruta.md).

## Licencia

[MIT](LICENSE).
