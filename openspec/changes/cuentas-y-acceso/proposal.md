# Proposal

## Why

TolochaTracks-web guardará rutas privadas de varias personas, y las rutas revelan domicilios y horarios. Antes de importar la primera hace falta saber quién entra, qué puede hacer y cómo se protege su cuenta.

Es el segundo cambio de `docs/hoja-de-ruta.md`. Los tres siguientes dependen de él.

## What Changes

- **Primer administrador** creado desde la configuración de Docker cuando no hay ninguna cuenta.
- **Inicio y cierre de sesión** en la web, con la sesión en el servidor, caducidad y límite de intentos fallidos.
- **Contraseñas**: longitud mínima, rechazo de las comunes, temporales que obligan a elegir otra al entrar.
- **Gestión de cuentas** por el administrador: alta, correo, rol, desactivación, contraseña temporal y eliminación.
- **Cuenta propia**: cada persona cambia su nombre, su zona horaria y su contraseña.
- **Recuperación** del acceso de un administrador con un comando en el servidor.
- **Sin cifrado no se entra** desde otros equipos, salvo permiso expreso en la configuración.
- **API**: toda operación declara quién puede usarla; sin declaración no compila.
- **Mejoras técnicas 1 y 2 de la hoja de ruta**: una dirección mal codificada devuelve 400 en lugar de 500, y el registro explica por qué MariaDB rechaza la conexión.
- **BREAKING (instalación)**: quien actualice desde 0.1.0 debe definir `ADMIN_EMAIL` y `ADMIN_PASSWORD` antes. Si no hay cuentas y faltan, la aplicación no arranca.

## Decisiones acordadas

Las tomó la persona responsable en la exploración del 27/12/2026.

| Tema | Decisión |
|---|---|
| Clientes | Solo la web, con cookie. La comprobación de identidad queda separada de la cookie para añadir después los tokens de la app. |
| Primer administrador | Las variables son obligatorias solo si no hay cuentas; después se ignoran. Su contraseña es temporal y no caduca. |
| Sesión | Caduca tras 12 horas sin uso, o 30 días con «Mantener la sesión iniciada», desmarcada por defecto. Máximo de 90 días. Varias a la vez. |
| Contraseña olvidada | El administrador asigna una temporal generada por la aplicación, que se muestra una vez. No se envían correos. |
| Intentos fallidos | 5 con el mismo correo e IP, o 30 desde una IP: 15 minutos de espera. |
| Reparto | La persona cambia contraseña, nombre y zona horaria. El administrador gestiona correo, rol, estado y eliminación. |
| Administradores | Puede haber varios y son cuentas normales con permisos añadidos. Ninguno puede quitarse a sí mismo el acceso. |
| Contraseñas | De 12 a 128 caracteres, sin exigir mezcla de tipos. La temporal caduca a los 7 días. |
| Zona horaria | Es la única preferencia de la cuenta y se aplica también a las rutas antiguas. |
| Tema | **Sigue en el navegador.** Sustituye a lo que dice `docs/hoja-de-ruta.md`, que lo situaba en la cuenta. |
| HTTP | Permitido solo desde el propio equipo, salvo que una variable acepte el riesgo. |
| Público sin entrar | Portada, «Acerca de», acceso, estado del servicio y documentación de la API. |

## Fuera de alcance

- Registro público, envío de correos y enlaces de recuperación.
- Tokens para la app Android, pantalla de dispositivos y sincronización.
- Doble factor, inicio de sesión con terceros y contraseñas que caducan periódicamente.
- Que una persona cambie su correo o elimine su cuenta.
- Registro de auditoría de las acciones del administrador.
- Tema por cuenta, unidades de medida, idiomas y zona horaria por ruta.
- Tablas de rutas. El borrado de las rutas al eliminar una cuenta se implementará y probará en `importacion-y-calculos`.

## Capabilities

### New Capabilities

- `acceso`: inicio y cierre de sesión, caducidad, límite de intentos, reglas de las contraseñas y protección de la conexión.
- `gestion-cuentas`: primer administrador, roles, alta, cambios, desactivación, eliminación, recuperación y datos propios.

### Modified Capabilities

- `api-publica`: cada operación declara su acceso; las direcciones mal codificadas devuelven 400.
- `aplicacion-web`: páginas privadas, navegación según la cuenta y aviso de sesión caducada.
- `despliegue`: primer administrador en la instalación, configuración del proxy y guía ampliada.
- `persistencia`: el motivo de un rechazo de MariaDB aparece en el registro.

## Impact

- **Código:** `apps/api` (servicios de cuentas y sesiones, operaciones, dos migraciones, configuración y un comando), `apps/web` (acceso, cuenta y administración), `e2e` y `scripts/smoke.ts`.
- **Datos:** tablas nuevas `cuentas` y `sesiones`. Revertir sus migraciones borra todas las cuentas.
- **Configuración:** `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `TRUSTED_PROXIES` y `ALLOW_INSECURE_HTTP`.
- **Dependencias nuevas:** ninguna. Node 26 incluye Argon2id.
- **Datos de terceros:** se incorpora al código una lista de contraseñas comunes de SecLists (licencia MIT), con su atribución.
- **CI:** el trabajo `navegador` necesitará MariaDB, por lo que cambia `.github/workflows/ci-main.yml`.
- **Aprobación:** revisar esta propuesta incluye aprobar la autenticación, el cambio de la CI y la lista de contraseñas.
