# Instalación

Necesitas Docker con el complemento Compose y los archivos `docker-compose.yml` y `.env.example` del repositorio.

## Primera instalación

```sh
cp .env.example .env
# Edita .env y rellena DB_PASSWORD y DB_ROOT_PASSWORD.
docker compose up -d --wait
```

La web y la API quedan en `http://127.0.0.1:3000`. El estado está en `/api/v1/health` y la documentación de la API en `/api/v1/docs`.

Las contraseñas se fijan al crear el volumen de MariaDB. Cambiarlas después en `.env` no las cambia en la base de datos.

## Proxy HTTPS

La aplicación no gestiona HTTPS y por defecto solo escucha en `127.0.0.1`. Para acceder desde otros equipos, pon delante un proxy inverso con certificado. Con Caddy basta:

```text
rutas.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

## Actualización

Haz antes una copia de seguridad.

```sh
docker compose pull
docker compose up -d --wait
```

La aplicación aplica sola las migraciones pendientes al arrancar. Si una falla, se detiene e indica cuál: revisa `docker compose logs app`.

## Copia de seguridad

Guarda la base de datos completa en `copia.sql`. Protege ese archivo: contiene todos los datos.

<!-- smoke:copia -->
```sh
docker compose exec -T db sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb-dump -u root --single-transaction --add-drop-database --databases tolochatracks' > copia.sql
```

Guarda también una copia de `.env` en un lugar seguro.

## Restauración

Sustituye la base de datos por la de `copia.sql`. Vale para una instalación vacía o existente.

<!-- smoke:restauracion -->
```sh
docker compose up -d --wait db
docker compose stop app
docker compose exec -T db sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -u root' < copia.sql
docker compose up -d --wait
```

## Volver a una versión anterior

1. Haz una copia de seguridad.
2. Si la versión nueva aplicó migraciones, reviértelas **con la imagen nueva**, antes de cambiarla. Cada ejecución revierte una sola migración y puede borrar datos:

   ```sh
   docker compose stop app
   docker compose run --rm app node apps/api/dist/revert.js --confirmar
   ```

3. En `.env`, fija la versión anterior:

   ```text
   TOLOCHATRACKS_IMAGE=ghcr.io/izquierdojl/tolochatracks-web:X.Y.Z
   ```

4. Levanta los servicios con `docker compose up -d --wait`.
