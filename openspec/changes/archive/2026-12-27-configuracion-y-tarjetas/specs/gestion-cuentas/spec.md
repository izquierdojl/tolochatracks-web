# Spec Delta

## MODIFIED Requirements

### Requirement: Datos propios

Cada persona SHALL poder cambiar su nombre, de 1 a 80 caracteres, su zona horaria, elegida entre las que ofrece la aplicación, y la vista por defecto de su historial: lista, tarjetas o calendario. SHALL NOT poder cambiar por sí misma su correo, su rol ni su estado.

#### Scenario: Cambiar nombre y zona

- **WHEN** una persona guarda otro nombre y la zona `Atlantic/Canary`
- **THEN** ambos se conservan al volver a entrar desde otro navegador

#### Scenario: Zona no válida

- **WHEN** envía una zona que no está en la lista
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y no cambia nada

#### Scenario: Datos reservados

- **WHEN** envía a la API su correo, su rol o su estado para cambiarlos
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y no cambia nada

#### Scenario: Cuenta ajena

- **WHEN** una persona cambia sus datos o su contraseña
- **THEN** las demás cuentas y sus sesiones no cambian, y no existe forma de indicar otra cuenta en esas operaciones

#### Scenario: Cambiar la vista por defecto

- **WHEN** una persona guarda «tarjetas» como vista
- **THEN** su nombre y su zona no cambian, y la vista se conserva al entrar desde otro navegador

#### Scenario: Vista por defecto no válida

- **WHEN** envía una vista distinta de las tres admitidas
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y no cambia nada

#### Scenario: Vista de las cuentas existentes

- **WHEN** se actualiza una instalación con cuentas, o se crea una cuenta nueva
- **THEN** su vista por defecto es la lista

## ADDED Requirements

### Requirement: Avatar propio

Cada persona SHALL poder guardar, sustituir, consultar y quitar el avatar de su cuenta. El avatar SHALL conservarse al desactivar la cuenta y borrarse al eliminarla.

#### Scenario: Guardar y sustituir el avatar

- **WHEN** guarda un avatar y después otro
- **THEN** solo se conserva el segundo, también al entrar desde otro navegador

#### Scenario: Quitar el avatar propio

- **WHEN** lo quita, y vuelve a pedir que se quite
- **THEN** la cuenta queda sin avatar y ambas peticiones terminan correctamente

#### Scenario: Consultar sin avatar

- **WHEN** pide su avatar y no tiene
- **THEN** se responde 404 con el código `NOT_FOUND`

#### Scenario: Desactivar y eliminar con avatar

- **WHEN** se desactiva y reactiva una cuenta con avatar, y después se elimina
- **THEN** lo conserva tras reactivarla, y al eliminarla no queda guardado

### Requirement: Imagen admitida como avatar

El sistema SHALL aceptar como avatar solo un JPEG completo de 256 × 256 píxeles y hasta 128 KiB, sin metadatos ni datos añadidos. SHALL rechazar cualquier otro contenido sin cambiar el avatar anterior.

#### Scenario: Formato o medidas no admitidos

- **WHEN** se envía un PNG, un JPEG de otras medidas, uno cortado o un cuerpo vacío
- **THEN** se responde 400 con el código `INVALID_AVATAR`, un motivo en español, y se conserva el avatar anterior

#### Scenario: Avatar con datos ocultos

- **WHEN** se envía un JPEG con metadatos EXIF, comentarios o datos después del final de la imagen
- **THEN** se responde 400 con el código `INVALID_AVATAR` y no se guarda nada

#### Scenario: Avatar demasiado grande

- **WHEN** el archivo supera 128 KiB
- **THEN** se responde 413 con el código `PAYLOAD_TOO_LARGE` y no se guarda nada

### Requirement: Privacidad del avatar y de la vista

El avatar y la vista por defecto SHALL ser accesibles solo para la propia cuenta. SHALL NOT aparecer en la gestión de cuentas ni en los registros.

#### Scenario: Avatar de otra cuenta

- **WHEN** dos cuentas, una de ellas administradora, tienen avatar y cada una consulta, cambia o quita el suyo
- **THEN** ninguna recibe ni modifica el de la otra, y no existe forma de indicar otra cuenta en esas operaciones

#### Scenario: Gestión sin avatar ni vista

- **WHEN** el administrador lista, crea o cambia cuentas
- **THEN** las respuestas no incluyen la vista por defecto ni indican si hay avatar

#### Scenario: Avatar sin acceso

- **WHEN** se pide, se envía o se quita un avatar sin sesión o con la contraseña temporal pendiente
- **THEN** se responde 401 con el código `UNAUTHENTICATED` o 403 con `PASSWORD_CHANGE_REQUIRED`, y no cambia nada

#### Scenario: Registros sin el avatar

- **WHEN** falla la base de datos al guardar un avatar
- **THEN** se responde 500 y el registro no incluye el contenido de la imagen
