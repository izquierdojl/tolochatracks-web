# gestion-cuentas Specification

## Purpose

Define cómo se crean y administran las cuentas de una instalación, qué controla cada persona sobre la suya y cómo se evita quedarse sin administrador.

## Requirements

### Requirement: Primer administrador

Cuando no exista ninguna cuenta, la aplicación SHALL crear al arrancar un administrador con el correo y la contraseña de la configuración. Si ya hay cuentas, SHALL ignorar esos valores. La contraseña SHALL ser temporal, sin fecha de caducidad.

#### Scenario: Primer arranque

- **WHEN** la aplicación arranca sin cuentas y con ambos valores válidos
- **THEN** existe un único administrador activo, con la zona `Europe/Madrid`, que debe cambiar la contraseña al entrar

#### Scenario: Arranques siguientes

- **WHEN** la aplicación vuelve a arrancar con otros valores, con valores no válidos o sin ellos
- **THEN** arranca y no crea ni modifica ninguna cuenta

#### Scenario: Faltan los valores

- **WHEN** no hay cuentas y falta un valor, el correo no es válido o la contraseña incumple las reglas
- **THEN** la aplicación termina con un error que nombra las variables afectadas, sin mostrar su contenido

#### Scenario: Primeros arranques simultáneos

- **WHEN** dos procesos arrancan a la vez sin cuentas
- **THEN** se crea un solo administrador y ambos arrancan

#### Scenario: Temporal del primer administrador

- **WHEN** el primer administrador entra por primera vez pasados 7 días
- **THEN** puede entrar y se le pide cambiar la contraseña

### Requirement: Permisos de administración

Solo un administrador activo SHALL poder consultar y gestionar cuentas ajenas. Los cambios de rol y de estado SHALL aplicarse en la siguiente petición, sin esperar a que caduque la sesión.

#### Scenario: Persona sin permisos

- **WHEN** una persona que no es administradora pide cualquier operación de gestión de cuentas
- **THEN** se responde 403 con el código `FORBIDDEN` y no cambia nada

#### Scenario: Pérdida del rol

- **WHEN** un administrador deja de serlo mientras tiene la sesión abierta
- **THEN** su siguiente operación de gestión recibe 403

### Requirement: Listado de cuentas

El administrador SHALL ver de cada cuenta el correo, el nombre, el rol, el estado, la zona horaria, la fecha de alta, el último acceso y si tiene pendiente cambiar la contraseña. SHALL NOT ver contraseñas ni ningún dato de rutas, tampoco su número.

#### Scenario: Consultar las cuentas

- **WHEN** el administrador pide el listado
- **THEN** recibe exactamente esos datos y el identificador de cada cuenta, ordenados por nombre

### Requirement: Alta de cuentas

El administrador SHALL poder crear cuentas indicando correo, nombre y rol. La aplicación SHALL generar una contraseña temporal y mostrarla una sola vez. SHALL NOT existir registro público.

#### Scenario: Cuenta nueva

- **WHEN** el administrador crea una cuenta
- **THEN** recibe la contraseña temporal, que sirve para entrar y no vuelve a aparecer en ninguna consulta

#### Scenario: Valores por defecto

- **WHEN** crea la cuenta sin indicar el rol
- **THEN** la cuenta no es administradora, está activa y usa la zona `Europe/Madrid`

#### Scenario: Correo repetido

- **WHEN** el correo pertenece a otra cuenta, activa o desactivada, aunque cambien las mayúsculas
- **THEN** se responde 409 con el código `EMAIL_IN_USE` y no se crea la cuenta

#### Scenario: Altas simultáneas

- **WHEN** llegan a la vez dos altas con el mismo correo
- **THEN** solo se crea una y la otra recibe `EMAIL_IN_USE`

### Requirement: Cambios por el administrador

El administrador SHALL poder cambiar el correo de cualquier cuenta y el rol de las ajenas. SHALL NOT poder cambiar el nombre ni la zona horaria de otra persona.

#### Scenario: Cambiar el correo

- **WHEN** cambia el correo de una cuenta
- **THEN** la persona entra con el nuevo y no con el anterior, y sus sesiones abiertas continúan

#### Scenario: Correo ocupado

- **WHEN** el correo nuevo pertenece a otra cuenta
- **THEN** se responde 409 con el código `EMAIL_IN_USE` y no cambia nada

#### Scenario: Datos que no le corresponden

- **WHEN** envía un nombre o una zona horaria para otra cuenta
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y no cambia nada

#### Scenario: Cuenta inexistente

- **WHEN** se intenta gestionar una cuenta que no existe
- **THEN** se responde 404 con el código `NOT_FOUND`

### Requirement: Desactivación y reactivación

El administrador SHALL poder desactivar y reactivar cuentas ajenas. Desactivar SHALL cerrar todas sus sesiones y conservar sus datos.

#### Scenario: Desactivar

- **WHEN** se desactiva una cuenta con la sesión abierta
- **THEN** su siguiente petición recibe 401 y no puede volver a entrar

#### Scenario: Reactivar

- **WHEN** se reactiva la cuenta
- **THEN** la persona entra con su contraseña de siempre y conserva sus datos, pero no recupera las sesiones anteriores

### Requirement: Contraseña temporal por olvido

El administrador SHALL poder generar una contraseña temporal para una cuenta ajena. SHALL mostrarse una sola vez, sustituir a la anterior y cerrar todas las sesiones de esa cuenta.

#### Scenario: Contraseña olvidada

- **WHEN** el administrador genera una temporal
- **THEN** la contraseña anterior y las sesiones de esa cuenta dejan de servir, y la temporal obliga a elegir otra

### Requirement: Eliminación de cuentas

El administrador SHALL poder eliminar cuentas ajenas, activas o no, escribiendo el correo de la cuenta como confirmación. La eliminación SHALL ser definitiva y borrar todos los datos de la cuenta.

#### Scenario: Eliminación confirmada

- **WHEN** escribe el correo de la cuenta, sin importar las mayúsculas
- **THEN** desaparecen la cuenta y sus sesiones, y el correo puede usarse en una cuenta nueva

#### Scenario: Confirmación errónea

- **WHEN** el correo escrito no coincide
- **THEN** se responde 400 con el código `CONFIRMATION_MISMATCH` y no se borra nada

### Requirement: Administrador siempre disponible

El sistema SHALL garantizar que siempre queda un administrador activo. Un administrador SHALL NOT poder desactivar, eliminar, cambiar de rol ni asignar una contraseña temporal a su propia cuenta.

#### Scenario: Acción sobre la cuenta propia

- **WHEN** un administrador intenta cualquiera de esas acciones sobre su cuenta
- **THEN** se responde 409 con el código `OWN_ACCOUNT` y no cambia nada

#### Scenario: Acciones cruzadas simultáneas

- **WHEN** los dos únicos administradores activos se quitan el rol, se desactivan o se eliminan mutuamente a la vez
- **THEN** solo se aplica una de las acciones, la otra se rechaza y queda un administrador activo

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

### Requirement: Recuperación desde el servidor

El proyecto SHALL ofrecer un comando en el servidor que asigne una contraseña temporal a un administrador indicando su correo. SHALL reactivar la cuenta si estaba desactivada y cerrar sus sesiones. SHALL NOT actuar sobre cuentas que no sean administradoras.

#### Scenario: Administrador sin acceso

- **WHEN** se ejecuta el comando con el correo de un administrador, activo o no
- **THEN** muestra una temporal con la que puede entrar y que debe cambiar

#### Scenario: Correo que no corresponde

- **WHEN** el correo falta, no existe o es de una cuenta no administradora
- **THEN** no cambia nada, termina con error y muestra los correos de los administradores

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
