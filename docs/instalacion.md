# Instalación

Necesitas Docker con el complemento Compose y los archivos `docker-compose.yml` y `.env.example` del repositorio.

## Primera instalación

```sh
cp .env.example .env
# Edita .env y rellena DB_PASSWORD, DB_ROOT_PASSWORD, ADMIN_EMAIL y ADMIN_PASSWORD.
docker compose up -d --wait
```

La web y la API quedan en `http://127.0.0.1:3000`. El estado está en `/api/v1/health` y la documentación de la API en `/api/v1/docs`.

Las contraseñas de la base de datos se fijan al crear el volumen de MariaDB. Cambiarlas después en `.env` no las cambia en la base de datos.

## Primer administrador

Si no hay ninguna cuenta, al arrancar se crea un administrador con `ADMIN_EMAIL` y `ADMIN_PASSWORD`. La contraseña debe tener de 12 a 128 caracteres y no ser una de las comunes, el correo ni «Administrador». Si faltan o no sirven, la aplicación no arranca y `docker compose logs app` nombra las variables.

Entra en la web con esos datos: te pedirá elegir otra contraseña. Desde **Cuentas** se crea la del resto de personas, cada una con una contraseña temporal que solo se muestra una vez y caduca a los 7 días. No hay registro público ni se envían correos.

Con alguna cuenta creada, las dos variables se ignoran y puedes borrarlas de `.env`.

Tras 5 fallos con un correo desde una misma dirección, o 30 desde una dirección, hay que esperar 15 minutos.

## Proxy HTTPS

La aplicación no gestiona HTTPS y por defecto solo escucha en `127.0.0.1`. Por HTTP solo se puede entrar desde el propio equipo (`localhost` o `127.0.0.1`). Para acceder desde otros equipos, pon delante un proxy inverso con certificado. Con Caddy en el mismo equipo basta:

```text
rutas.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

Y en `.env`, indica que se confíe en él:

```text
TRUSTED_PROXIES=uniquelocal
```

Sin esa variable, al entrar aparece el error `HTTPS_REQUIRED`.

**Atención:** `uniquelocal` solo es seguro mientras `BIND_ADDRESS` siga en `127.0.0.1`. Si abres el puerto a la red, cualquier equipo de ella podría falsear las cabeceras y hacerse pasar por el proxy: en ese caso indica la dirección IP exacta del proxy.

También se admiten varios valores separados por comas y rangos de red, desde `/8` en IPv4 y `/7` en IPv6. Los más amplios se rechazan y la aplicación no arranca.

Con otro proxy, comprueba que conserva la cabecera `Host` y envía `X-Forwarded-Proto` y `X-Forwarded-For`. Nginx no lo hace por defecto:

```nginx
proxy_set_header Host $http_host;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

Usa `$http_host` y no `$host`, que descarta el puerto: con HTTPS en un puerto distinto del 443, no se podría entrar.

Para importar rutas, el proxy tiene que admitir archivos de 25 MB. Nginx solo admite 1 MB por defecto: añade en su bloque `server` o `location`:

```nginx
client_max_body_size 26m;
```

Si falta, la web indica que el servidor no admite archivos tan grandes. Caddy no limita el tamaño.

## Uso sin HTTPS

No se recomienda. Si aceptas que las contraseñas y las rutas viajen sin cifrar, por ejemplo en una red que controlas, define en `.env`:

```text
BIND_ADDRESS=0.0.0.0
ALLOW_INSECURE_HTTP=true
```

Sin HTTPS el navegador no permite copiar con el botón la contraseña temporal: hay que seleccionarla.

## Recuperar un administrador

Si ningún administrador puede entrar, este comando asigna una contraseña temporal a uno y lo reactiva si estaba desactivado. Cambia el correo del final por el suyo:

<!-- smoke:recuperacion -->
```sh
docker compose exec -T app node apps/api/dist/reset-admin.js admin@example.org
```

La contraseña aparece en la salida del comando, no en los registros. Si el correo no es de un administrador, no cambia nada y muestra los que hay.

El comando no borra una espera por intentos fallidos. Aguarda los 15 minutos o reinicia la aplicación con `docker compose restart app`.

## Actualización

Haz antes una copia de seguridad.

```sh
docker compose pull
docker compose up -d --wait
```

La aplicación aplica sola las migraciones pendientes al arrancar. Si una falla, se detiene e indica cuál: revisa `docker compose logs app`.

### Desde la 0.1.0

La versión siguiente añade las cuentas y **no arranca sin un primer administrador**.

1. Haz una copia de seguridad.
2. Añade `ADMIN_EMAIL` y `ADMIN_PASSWORD` a `.env`. Si usas un proxy, también `TRUSTED_PROXIES` (ver [Proxy HTTPS](#proxy-https)).
3. Sustituye `docker-compose.yml` por el de la versión nueva: el anterior no pasa esas variables a la aplicación.
4. Actualiza la imagen con los comandos anteriores. Al arrancar se crean las tablas y el administrador.
5. Entra, cambia la contraseña y, si quieres, retira de `.env` las dos primeras variables.

### Importación de rutas

La versión que añade la importación de rutas crea tres tablas (`archivos`, `archivos_partes` y `rutas`) sin cambiar las que había, y no tiene variables nuevas. Antes de actualizar:

1. Haz una copia de seguridad.
2. Si usas Nginx, añade `client_max_body_size 26m;` (ver [Proxy HTTPS](#proxy-https)).

La base de datos crece con las rutas: guarda todos sus puntos y el archivo original, comprimidos. La copia de seguridad los incluye.

### Historial y detalle

La versión que añade la consulta de las rutas suma una columna a la tabla `rutas` para sus miniaturas, y no tiene variables nuevas. Haz antes una copia de seguridad.

Las rutas importadas antes no tienen miniatura y muestran el icono de su actividad. Se crea al reemplazarlas con su archivo.

### Edición, etiquetas y papelera

La versión que añade la edición de rutas suma tres columnas a la tabla `rutas` y crea las tablas `etiquetas` y `rutas_etiquetas`, y no tiene variables nuevas. Haz antes una copia de seguridad.

### Panel de estadísticas

La versión que añade el panel de estadísticas no tiene migraciones ni variables nuevas: basta con actualizar la imagen. Las cifras salen de lo que ya estaba guardado de cada ruta. Esa versión no añadió nada que revertir en la base de datos.

### Configuración y tarjetas

La versión que añade las tarjetas, la página de «Configuración» y el avatar aplica dos migraciones: una suma a la tabla `cuentas` la columna con la vista por defecto del historial y otra crea la tabla `avatares`. No tiene variables nuevas ni cambia los datos que había. Haz antes una copia de seguridad.

Los avatares se guardan en la base de datos, así que la copia de seguridad los incluye. Si usas Nginx no hay que cambiar nada: un avatar no supera 128 KiB.

### Registro de actividad

La versión que añade el «Registro» crea dos tablas, `registro` y `registro_rutas`, vacías, sin cambiar las que había y sin variables nuevas. Haz antes una copia de seguridad. No se reconstruye la actividad anterior a la actualización.

Cada cuenta tiene su propio registro, que solo ve su dueño o dueña; el administrador no ve registros ni rutas ajenas. No es el registro técnico del servidor. Guarda durante un año (365 días de 24 horas) las importaciones, desde la web o desde la app, los cambios de rutas, etiquetas, papelera y purga automática, los accesos, los cambios de seguridad y de preferencias de la cuenta, las acciones del administrador y las descargas.

- **Datos personales:** el origen, la dirección IP y el navegador se anotan en los accesos, en el cambio de contraseña y al vaciar el registro. Las IP y los navegadores se conservan un año, también en las copias de seguridad. Restaurar una copia anterior recupera entradas o nombres que se hubieran borrado después.
- **Rutas eliminadas definitivamente:** sus entradas anteriores pierden el nombre, las notas (de las que solo se anota que cambiaron, nunca su texto), las etiquetas y el nombre del archivo; conservan su fecha y su actividad.
- **`TRUSTED_PROXIES`:** la IP anotada es la que ve la aplicación. Con un proxy de confianza declarado se usa la que envía en `X-Forwarded-For`; sin declararlo, se ignora esa cabecera y se guarda la dirección real de la conexión. Una configuración equivocada haría que todas las IP fueran las del proxy o que se pudieran falsear (ver [Proxy HTTPS](#proxy-https)).
- **Conservación y vaciado:** las entradas caducadas se borran al arrancar y cada hora, también las de cuentas desactivadas. Al eliminar una cuenta se borran todas las suyas. Cada persona puede vaciar su registro; queda una entrada que indica que se ha vaciado.

### Accesorios

La versión que añade los accesorios crea cinco tablas vacías (`tipos_accesorio`, `accesorios`, `accesorios_actividades`, `accesorios_fotos` y `rutas_accesorios`), sin cambiar las que había y sin variables nuevas. Haz antes una copia de seguridad.

Cada cuenta puede guardar hasta 200 accesorios con su foto opcional. Las fotos se guardan en la base de datos, así que la copia de seguridad las incluye: cada foto ocupa como máximo 512 KiB y el conjunto de una cuenta llena, unos 100 MB. Una ruta conserva sus accesorios si se manda a la papelera o se restaura.

Junto a la foto de un accesorio hay un enlace «Buscar imágenes» que abre una búsqueda en DuckDuckGo con el modelo escrito. Solo recibe el modelo y solo si se pulsa el enlace; el servidor y la web no piden nada a DuckDuckGo ni a ningún otro sitio por su cuenta. Las imágenes que se copien de internet pueden tener derechos de autor: solo las ve la dueña de la cuenta, pero conviene comprobar que se pueden usar antes de copiarlas.

## Papelera

Una ruta borrada pasa a la papelera de su cuenta: deja de verse en el historial, el calendario, el detalle y las descargas, y se puede restaurar durante 30 días. Pasado ese plazo se elimina definitivamente, con sus puntos; la aplicación lo comprueba al arrancar y cada hora. También se puede eliminar antes desde la papelera. El administrador no ve las papeleras ajenas.

- **Archivo original compartido:** de un GPX con varias rutas se guarda un solo archivo. Se conserva, con el recorrido de la ruta eliminada dentro, mientras lo use otra ruta.
- **Copias de seguridad:** las copias anteriores siguen conteniendo las rutas eliminadas, y restaurar una las recupera. Si deben desaparecer, borra también esas copias.
- **Registros del proxy:** el texto que se busca en el historial viaja en la dirección de la petición (`?texto=…`). Si tu proxy guarda las direcciones en sus registros, quedará en ellos.

## Mapas y privacidad

El detalle de una ruta dibuja el recorrido sobre un mapa. El fondo lo sirve un proveedor externo: OpenStreetMap, que es el inicial, OpenTopoMap o CyclOSM. Es la única petición que la web hace a otros dominios; la lista, el calendario y las demás páginas no hacen ninguna.

Al ver una ruta, el proveedor elegido recibe desde el navegador de cada persona:

- su dirección IP y los datos habituales del navegador;
- la zona y el nivel de detalle del mapa que se ve, que suelen coincidir con la zona de la ruta;
- la dirección de tu instalación (solo el origen, por ejemplo `https://rutas.example.org`), pero no la de la ruta que se está viendo.

No recibe el archivo de la ruta, sus puntos, su trazado ni la cuenta.

Para evitarlo, cada persona puede elegir **«Sin mapas»** junto al mapa: el recorrido se dibuja sobre un fondo liso y no se pide nada a otros servidores. La elección se guarda en ese navegador, así que hay que repetirla en cada dispositivo, y la primera vez que se abre una ruta ya se habrá cargado OpenStreetMap. No hay un ajuste de la instalación que desactive los mapas para todos.

No añadas en el proxy la cabecera `Referrer-Policy: no-referrer` (ni `same-origin`): el navegador dejaría de enviar la dirección de la instalación y [OpenStreetMap exige recibirla](https://operations.osmfoundation.org/policies/tiles/), por lo que rechazaría las imágenes. El recorrido se seguiría viendo, con un aviso de que no se ha podido cargar el fondo. Si tu proxy fija esa cabecera, usa `strict-origin-when-cross-origin`, que es el comportamiento habitual de los navegadores.

Los proveedores ofrecen sus mapas sin garantía de disponibilidad y con sus propias condiciones de uso.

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

**Para volver a la versión anterior a los accesorios** hay que ejecutar el comando de reversión cinco veces. **Se pierden los accesorios, sus fotos y sus asociaciones; las rutas no cambian**. Las entradas `accesorio` del registro permanecen, y la versión anterior las muestra con el texto genérico «Actividad».

**Para volver a la versión anterior al registro de actividad** hay que ejecutarlo siete veces: las cinco anteriores y dos más. **Se pierde el registro y nada más**.

**Para volver a la versión anterior a la configuración y las tarjetas** hay que ejecutarlo nueve veces: las siete anteriores y las dos de esas migraciones. **Se pierden los avatares y las vistas por defecto elegidas**.

**Para volver a la versión anterior al panel de estadísticas** hay que ejecutarlo nueve veces, las mismas que antes: el panel no añadió migraciones.

**Para volver a la versión anterior a la edición y la papelera** hay que ejecutarlo catorce veces: las nueve anteriores y cinco más. **Se pierden además las etiquetas, las notas y la marca de actividad corregida**, y **las rutas que estén en la papelera vuelven al historial**: si no las quieres recuperar, vacía antes la papelera de cada cuenta. Los nombres y las actividades que se hayan cambiado se conservan.

**Para volver a la versión anterior al historial** hay que ejecutarlo quince veces: las catorce anteriores y una más. Se pierden además las miniaturas.

**Para volver a la versión anterior a la importación de rutas** hay que ejecutarlo dieciocho veces: las quince anteriores y una por cada una de las tres tablas. **Se borran todas las rutas importadas**, con sus puntos y archivos originales; las cuentas se conservan.

**Para volver a la 0.1.0** hay que ejecutarlo veinte veces: las dieciocho anteriores y las dos de las cuentas. **Se borran además todas las cuentas y sesiones**. En los dos casos, haz antes la copia de seguridad.
