# Design

## Context

La motivación, las decisiones de producto y lo que queda fuera están en `proposal.md`. Condicionan el diseño:

- `createApp` recibe sus dependencias por parámetro y las operaciones son objetos `RouteDefinition` (`apps/api/src/routes/define.ts`), de los que salen la ruta y el documento OpenAPI. Hoy no conocen ni la identidad ni los parámetros de la dirección.
- No hay ninguna migración real: `migrations/index.ts` está vacío. Los tests de integración que llaman a `start` le pasan migraciones propias o ninguna.
- `e2e/server.ts` usa una base de datos simulada, y el trabajo `navegador` de la CI no levanta MariaDB.
- La aplicación no gestiona HTTPS. En Docker, las conexiones pueden llegar con la IP de la pasarela y no con la del cliente.
- Es un solo proceso; repartirlo en réplicas está descartado desde `base-proyecto-y-ci`.
- Comprobado el 27/12/2026: `crypto.argon2` funciona en Node 26.14 y en `node:26.15-alpine`, y `@types/node` lo incluye. `Intl.supportedValuesOf("timeZone")` devuelve 418 zonas en ambos, sin `UTC`.

## Goals / Non-Goals

**Goals:**

- Que olvidar proteger una operación sea un error de compilación y no un fallo de seguridad.
- Que los tres cambios siguientes reciban la cuenta ya comprobada, sin leer cookies.
- Que los tokens de la app se añadan en un solo punto.

**Non-Goals:**

- Un sistema de permisos configurable: bastan dos roles.
- Resistir un ataque repartido entre muchas IP.
- Proteger las cuentas frente a quien controla el servidor o la base de datos.

## Decisions

### 1. Nombres

Rutas, tablas, columnas y campos JSON del dominio van en español (`/cuentas`, `correo`, `zonaHoraria`), como la dirección `/rutas/:id` que ya anticipa el código. El contrato técnico existente (`error`, `code`, `status`) y los identificadores del código siguen en inglés. Las columnas usan `snake_case` y los campos JSON, `camelCase`.

### 2. Modelo de datos

Dos migraciones, con un único `CREATE TABLE` en cada una:

`0001_crear_cuentas`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `int unsigned` autoincremental | Clave primaria |
| `correo` | `varchar(254)`, intercalación `utf8mb4_bin` | Único. Se guarda recortado y en minúsculas |
| `nombre` | `varchar(80)` | |
| `clave_hash` | `varchar(255)` | Formato PHC |
| `clave_temporal` | `boolean` | Obliga a cambiarla |
| `clave_caduca_en` | `datetime(3)`, admite nulo | Nulo: no caduca |
| `rol` | `varchar(20)` | `persona` o `administrador` |
| `activa` | `boolean` | |
| `zona_horaria` | `varchar(64)` | Por defecto, `Europe/Madrid` |
| `creada_en` | `datetime(3)` | |
| `ultimo_acceso_en` | `datetime(3)`, admite nulo | Último inicio de sesión |

`0002_crear_sesiones`

| Columna | Tipo | Notas |
|---|---|---|
| `id_hash` | `binary(32)` | Clave primaria: SHA-256 del identificador |
| `cuenta_id` | `int unsigned` | Clave foránea a `cuentas` con borrado en cascada; indexada |
| `mantener` | `boolean` | 30 días en lugar de 12 horas |
| `creada_en`, `usada_en` | `datetime(3)` | |

La intercalación binaria evita que MariaDB considere iguales dos correos que solo difieren en acentos. `down` elimina la tabla. `Database` deja de ser `Kysely<any>` y pasa a tener los tipos de estas tablas; los tests con tablas propias amplían el tipo.

Los booleanos llegan de MariaDB como 0 y 1: la conversión se hace en un único lugar.

### 3. Sesiones con cookie opaca

El identificador son 32 bytes aleatorios en base64url. La cookie se llama `tolochatracks_sesion`, con `HttpOnly`, `SameSite=Strict`, `Path=/` y `Secure` cuando la petición es HTTPS. Sin «mantener» no lleva caducidad; con ella, `Max-Age` de 90 días. Los plazos reales los comprueba siempre el servidor con `usada_en` y `creada_en`.

- `usada_en` se actualiza como mucho una vez por minuto, para no escribir en cada petición.
- Cada petición privada lee la sesión y su cuenta en una consulta: desactivar o cambiar el rol tiene efecto inmediato.
- Las sesiones caducadas se borran en cada inicio de sesión. No hace falta una tarea periódica.
- Cambiar la contraseña sustituye el identificador de la sesión en uso y borra las demás.
- La cookie se lee con una función propia pequeña: no se añade `cookie-parser`.
- El reloj se recibe como parámetro, para probar los plazos sin esperar.

**Alternativa:** JWT. No permite cerrar sesiones al instante sin consultar igualmente la base de datos.

### 4. Acceso obligatorio en cada operación

`RouteDefinition` gana un campo obligatorio `access`:

| Valor | Quién | Ejemplos |
|---|---|---|
| `public` | Cualquiera | `/health`, documentación, `/sesion` |
| `session` | Sesión válida, aunque deba cambiar la contraseña | Cambiar la contraseña |
| `account` | Sesión válida sin cambio pendiente | Datos propios y, más adelante, rutas |
| `admin` | Como `account`, con rol de administrador | `/cuentas` |

`registerRoutes` comprueba, en este orden: conexión cifrada, origen, identidad, permiso y datos. El manejador recibe la cuenta ya comprobada, con un tipo que no admite ausencia salvo en las públicas. También gana `params`, para validar los de la dirección con Zod.

La identidad la obtiene una función `authenticate(req)` que hoy solo mira la cookie. Ahí se añadirán los tokens de la app.

Las operaciones de datos propios no aceptan identificador de cuenta: siempre usan el de la sesión. Los cuerpos se validan con objetos estrictos, que rechazan campos desconocidos.

### 5. Operaciones

Todas bajo `/api/v1`.

| Operación | Acceso | Resultado |
|---|---|---|
| `POST /sesion` `{correo, clave, mantener}` | `public` | 200 con `{cuenta}` y la cookie |
| `GET /sesion` | `public` | 200 con `{cuenta}` o `{cuenta: null}` |
| `DELETE /sesion` | `public` | 204 siempre; borra la cookie |
| `PUT /cuenta/clave` `{actual, nueva}` | `session` | 204 |
| `PATCH /cuenta` `{nombre?, zonaHoraria?}` | `account` | 200 con `{cuenta}` |
| `GET /zonas-horarias` | `account` | 200 con la lista |
| `GET /cuentas` | `admin` | 200 con la lista |
| `POST /cuentas` `{correo, nombre, rol?}` | `admin` | 201 con `{cuenta, claveTemporal}` |
| `PATCH /cuentas/:id` `{correo?, rol?, activa?}` | `admin` | 200 con `{cuenta}` |
| `POST /cuentas/:id/clave-temporal` | `admin` | 200 con `{claveTemporal}` |
| `POST /cuentas/:id/eliminar` `{correo}` | `admin` | 204 |

- `GET /sesion` responde 200 sin sesión porque la portada lo consulta siempre, y un 401 ensuciaría la consola del navegador (un test vigente exige que no haya errores).
- Eliminar es un `POST` porque necesita un cuerpo con la confirmación. En la dirección, el correo acabaría en los registros del proxy.
- Las zonas las sirve la API, con `UTC` añadida, porque la lista del navegador puede diferir de la de Node.
- `PATCH /cuentas/:id` sobre la cuenta propia admite solo `correo`; `rol` o `activa` devuelven `OWN_ACCOUNT`.

### 6. Contraseñas

- **Algoritmo:** Argon2id de `node:crypto`, asíncrono, con 19 MiB, 2 pasadas, paralelismo 1, sal de 16 bytes y resultado de 32. El valor guardado incluye los parámetros en formato PHC, para poder subirlos después.
- **Normalización:** NFC antes de calcular y comparar, para que un acento escrito en otro teclado sea el mismo. La longitud se cuenta en caracteres Unicode, no en bytes.
- **Cuenta inexistente:** se calcula igualmente contra un valor ficticio, para que el tiempo de respuesta no la delate.
- **Comunes:** un módulo TypeScript con las entradas de SecLists de 12 caracteres o más, hasta 10 000, en minúsculas y con la atribución de su licencia. Al ser un módulo, entra en la compilación sin copiar archivos. Se guarda también el script que lo genera, que no se ejecuta en la CI.
- **Temporal:** 16 caracteres al azar en cuatro grupos (`xxxx-xxxx-xxxx-xxxx`), con un alfabeto de 32 símbolos sin los que se confunden, elegidos con `crypto`.

**Alternativas:** `argon2` o `bcrypt` de npm añaden una dependencia nativa sin necesidad. Scrypt es válido, pero Argon2id ya está disponible.

### 7. Límite de intentos en memoria

Un contador con dos tipos de clave: correo e IP (5 fallos) e IP (30 fallos), con ventana y espera de 15 minutos. El cambio de contraseña usa la misma pieza con el identificador de la cuenta (5 fallos).

- El intento se **reserva antes** de calcular la contraseña. Contar al terminar dejaría pasar muchos intentos simultáneos. Si acierta, se libera la reserva y se borra el contador de correo e IP, pero no los demás fallos de la IP.
- Acertar en una cuenta desactivada o con la temporal caducada no cuenta como fallo.
- Los intentos durante la espera no la prolongan.
- Las IPv6 se agrupan por `/64`, que suele corresponder a un solo cliente.
- Hay un máximo de 10 000 claves; al superarlo se descartan primero las vencidas y después las más antiguas.
- La respuesta 429 incluye `Retry-After` y el mensaje, los minutos.

**Alternativa:** guardarlo en MariaDB. Sobreviviría a los reinicios, pero añade una tabla y escrituras provocadas por un atacante. Quien ataca no puede reiniciar el servicio.

### 8. Cifrado, proxy y origen

- `TRUSTED_PROXIES`: lista separada por comas de IP, rangos CIDR o los nombres `loopback`, `linklocal` y `uniquelocal`. Se pasa a `trust proxy` de Express. Vacía por defecto. No se admiten `true`, números ni rangos más amplios que `/8` en IPv4 o `/7` en IPv6, los de las redes privadas mayores. Express compara las IPv4 con los rangos IPv6 como `::ffff:a.b.c.d`; por eso, a un rango IPv6 que las incluya se le exige el equivalente a `/8` (`/104`).
- `ALLOW_INSECURE_HTTP`: `true` o `false`; por defecto, `false`.

Una petición se acepta si `req.secure`, si el equipo de `Host` es `localhost`, `127.0.0.1` o `[::1]`, o si se permite HTTP. Se mira `Host` y no la IP porque en Docker la IP puede ser la de la pasarela. Quien falsee `Host` solo se perjudica a sí mismo: esta comprobación protege a la persona de enviar su contraseña sin cifrar, no autoriza a nadie.

Para los métodos que modifican datos, si llega `Origin` debe coincidir con `req.protocol` y `req.host`. También detecta un proxy que cambia `Host` a `127.0.0.1`, como hace Nginx por defecto. Sin `Origin` se acepta: no es un navegador, y la cookie `SameSite=Strict` cubre el resto.

Los mensajes de `HTTPS_REQUIRED` y `ORIGIN_NOT_ALLOWED` mencionan `TRUSTED_PROXIES`, porque la causa más probable es no haberla definido.

En desarrollo, Vite debe conservar el `Host` original (`changeOrigin: false` de forma explícita en su proxy) para que el origen coincida.

La guía propone `TRUSTED_PROXIES=uniquelocal` con Caddy en el mismo equipo, **solo mientras `BIND_ADDRESS` siga en `127.0.0.1`**. Si el puerto se abre a la red, cualquier equipo de ella podría falsear las cabeceras; en ese caso hay que indicar la IP exacta del proxy.

### 9. Primer administrador

`start` lo crea después de migrar y antes de escuchar. La configuración solo transporta los dos valores y no los valida, porque con cuentas ya creadas deben ignorarse aunque sean incorrectos. Si no hay cuentas y no son válidos, se lanza el `ConfigError` existente con los nombres. El nombre inicial es «Administrador».

Con dos arranques simultáneos, la clave única del correo rechaza la segunda inserción; ese error se trata como éxito si ya existe alguna cuenta.

En `docker-compose.yml` se pasan como `${ADMIN_EMAIL:-}`: Compose no puede saber si hacen falta. `ADMIN_PASSWORD` se añade a los secretos que oculta el registro.

### 10. Siempre un administrador activo

Las operaciones que cambian el rol, el estado o eliminan se hacen en una transacción que bloquea con `SELECT ... FOR UPDATE` las filas de los administradores activos, ordenadas por `id` para evitar interbloqueos. Dentro se vuelve a comprobar que quien actúa sigue siendo administrador activo.

Como nadie puede actuar sobre sí mismo, quien actúa siempre permanece. En las acciones cruzadas, la segunda espera, encuentra que ya no es administradora y recibe 403.

### 11. Comando de recuperación

`apps/api/src/reset-admin.ts`, con el patrón de `revert.ts` y `revert-command.ts`: una función comprobable y un archivo que la ejecuta.

```sh
docker compose exec app node apps/api/dist/reset-admin.js correo@example.org
```

La temporal se escribe en la salida del comando, no en los registros del contenedor. Si el correo no sirve, muestra los de los administradores: quien ejecuta el comando ya controla la base de datos, y así puede descubrir un correo mal escrito. Como los contadores están en memoria, una espera en curso no se borra: la guía lo indica.

### 12. Web

| Dirección | Acceso | Contenido |
|---|---|---|
| `/acceso` | Pública | Formulario de entrada |
| `/cambiar-clave` | Sesión | Cambio obligatorio |
| `/cuenta` | Cuenta | Datos propios y contraseña |
| `/administracion/cuentas` | Administrador | Listado y acciones |

- La sesión es una consulta de TanStack Query a `GET /sesion`. Un componente de ruta decide si se muestra la página, se pide entrar o se exige cambiar la contraseña.
- La vuelta se guarda en `?volver=`. Solo se aceptan direcciones que, resueltas contra el origen actual, sigan en él.
- Un cliente HTTP único interpreta los errores de la API. Ante un `UNAUTHENTICATED` vacía los datos guardados y lleva a `/acceso`.
- Al entrar y al salir se vacía toda la caché de consultas.
- Los diálogos usan `<dialog>`, que ya gestiona el foco y la tecla Escape.
- La contraseña temporal vive solo en el estado del diálogo.
- Los formularios usan `autocomplete` con `username`, `current-password` y `new-password`.
- La portada deja de anunciar las cuentas como pendientes.

### 13. Mejoras técnicas de la hoja de ruta

- **Dirección mal codificada:** el error de decodificación de Express no lleva `type`, así que `errorHandler` lo trata como interno. Se reconocerá como `URIError` con `status` 400 y se devolverá `BAD_REQUEST`.
- **Motivo del rechazo:** `waitForDatabase` traduce el código del error de `mysql2` a una frase en español (`ER_ACCESS_DENIED_ERROR`, `ER_DBACCESS_DENIED_ERROR`, `ER_BAD_DB_ERROR`, `ECONNREFUSED`, `ENOTFOUND`; el resto, solo el código). Nunca copia el mensaje original. Se registra cuando cambia el motivo y se incluye en el error final. Sigue reintentando hasta los 60 segundos, porque MariaDB puede estar creando el usuario.

### 14. Pruebas

| Ámbito | Herramienta |
|---|---|
| Reglas, límite, plazos, cookie, origen, proxy y configuración | Vitest, sin base de datos |
| Operaciones, concurrencia, primer administrador y comando | Vitest contra MariaDB, con la aplicación real |
| Interfaz | Playwright con la API real y MariaDB |
| Instalación y comando documentado | `scripts/smoke.ts` |

- Los tests de navegador pasan a usar MariaDB real: simular las cuentas crearía una segunda implementación que mantener. `e2e/server.ts` crea una base de datos temporal y la borra al parar. En local hace falta `npm run test:db:up`, y el trabajo `navegador` ejecuta ese comando antes.
- Un test recorre todas las operaciones publicadas y comprueba las que no son públicas sin sesión, con contraseña temporal y sin rol. Las operaciones futuras quedan cubiertas solas.
- Un argumento `now` sustituye al reloj; no se esperan plazos reales.
- Los correos de prueba usan `example.org` y las contraseñas son ficticias.

## Risks / Trade-offs

- [Proxy sin declarar en `TRUSTED_PROXIES`: nadie puede entrar tras actualizar] → Los errores nombran la variable y la guía incluye el ejemplo completo con Caddy.
- [`uniquelocal` con el puerto abierto permite falsear la IP y el cifrado] → Vacía por defecto y advertencia junto al ejemplo.
- [Todas las personas comparten IP detrás de un proxy no declarado o de la pasarela de Docker] → El límite por correo e IP sigue actuando por cuenta; el de 30 fallos podría afectar a todas durante 15 minutos.
- [Los contadores se pierden al reiniciar] → Aceptado: solo quien administra puede hacerlo.
- [Un administrador puede entrar en una cuenta ajena con una temporal] → No se puede impedir a quien controla el servidor, pero la persona lo nota porque su contraseña deja de servir.
- [Si faltan los datos del administrador, `restart: unless-stopped` repite el arranque sin fin] → El registro nombra las variables en cada intento y no se modifica nada.
- [Revertir las migraciones borra las cuentas] → La guía lo advierte y exige una copia previa.
- [Un correo mal escrito por el administrador impide entrar] → Se corrige desde la gestión, o el comando lo muestra si es de un administrador.

## Migration Plan

1. Hacer una copia de seguridad.
2. Añadir `ADMIN_EMAIL` y `ADMIN_PASSWORD` a `.env`; con proxy, también `TRUSTED_PROXIES`.
3. Sustituir `docker-compose.yml` por el de la versión nueva: el anterior no pasa esas variables a la aplicación.
4. Actualizar la imagen. Al arrancar se crean las tablas y el administrador.
5. Entrar, cambiar la contraseña y, si se quiere, retirar las dos primeras variables de `.env`.

**Vuelta atrás:** revertir dos veces la última migración con la imagen nueva y fijar la 0.1.0. Se pierden las cuentas y las sesiones; en este punto todavía no hay rutas.
