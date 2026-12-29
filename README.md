# TolochaTracks-web

Aplicación libre y autoalojada, con API y web, para archivar, consultar y analizar rutas GPS. Complementa a la app Android [TolochaTracks](https://github.com/izquierdojl/tolochatracks). El nombre viene de la sierra de Tolocha, en el Bajo Aragón.

## Estado

En construcción. Están la base (API documentada, web con la identidad y los temas, MariaDB, migraciones reversibles e imagen Docker), las cuentas (primer administrador, acceso con sesión, gestión de cuentas y datos propios), la importación de rutas en JSON de TolochaTracks y GPX, y el historial: lista y calendario, detalle de cada ruta con mapa, cifras, gráficas y parciales, y descarga en GPX, JSON o el archivo original. Las cifras son las mismas que en la app. También están la edición del nombre, las notas, la actividad y las etiquetas de cada ruta, la búsqueda, los filtros por etiqueta y la papelera, que guarda 30 días lo borrado. Al entrar se ve el panel de estadísticas: totales, evolución y reparto por actividad de una semana, un mes o un año, los récords históricos y los filtros por actividad y etiquetas; el calendario tiene además una vista anual. El historial se puede ver también en tarjetas, con el trazado en grande, y cada persona elige en «Configuración» con qué vista se abre y qué avatar tiene. Cada cuenta tiene además su «Registro»: importaciones, cambios en rutas, etiquetas y accesorios, accesos, cambios de la cuenta y descargas, con filtros y opción de vaciarlo; se conserva un año.

También hay un fichero de «Accesorios» con sus tipos propios: modelo, precio, fecha de adquisición, descripción y foto opcional. Los accesorios se asocian a las rutas a mano, en lote o por defecto según la actividad al importar, y muestran la fecha de adquisición y las cinco cifras: salidas, kilómetros, tiempo activo, coste por salida y coste por kilómetro. Se pueden retirar conservando su historial, reactivar o eliminar, y añadir a rutas anteriores desde su ficha. Las fotos se guardan en la base de datos: ocupan como máximo 512 KiB cada una y hacen crecer las copias de seguridad (como mucho unos 100 MB por cuenta llena). El enlace «Buscar imágenes» abre una búsqueda en DuckDuckGo con el modelo solo cuando se pulsa; ni el servidor ni la web piden nada a terceros por su cuenta. Las imágenes copiadas de internet pueden tener derechos de autor: conviene comprobar que se pueden usar antes de copiarlas.

El fondo de los mapas lo sirven proveedores externos y se puede desactivar; la [guía de instalación](docs/instalacion.md#mapas-y-privacidad) explica qué reciben. La app Android ya envía rutas a la API desde su versión 0.14.0.

## Instalación

Con Docker Compose. Sigue la [guía de instalación](docs/instalacion.md).

## Desarrollo local

Necesitas Node.js 26 (ver `.nvmrc`) y Docker.

```sh
npm ci
npm run test:db:up
docker compose -f docker-compose.test.yml exec db mariadb -u root -ptest -e "CREATE DATABASE IF NOT EXISTS tolochatracks_dev"
DB_HOST=127.0.0.1 DB_PORT=3307 DB_NAME=tolochatracks_dev DB_USER=root DB_PASSWORD=test \
  ADMIN_EMAIL=admin@example.org ADMIN_PASSWORD=pinos-de-tolocha-2026 npm run dev
```

La web queda en `http://localhost:5173` y la API en `http://localhost:3000/api/v1`. El ejemplo usa la MariaDB desechable de los tests. `ADMIN_EMAIL` y `ADMIN_PASSWORD` crean el primer administrador, que al entrar elige otra contraseña; solo hacen falta mientras no haya cuentas.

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
