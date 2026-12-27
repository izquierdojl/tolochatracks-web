# acceso Specification

## Purpose

Garantiza que solo entra en TolochaTracks quien tiene una cuenta activa, y que sus sesiones y contraseñas están protegidas también en instalaciones domésticas.

## Requirements

### Requirement: Inicio de sesión

El sistema SHALL permitir entrar con correo y contraseña a las cuentas activas. SHALL NOT distinguir mayúsculas en el correo ni revelar si una cuenta existe a quien no conoce su contraseña.

#### Scenario: Entrada correcta

- **WHEN** una persona con la cuenta activa envía su correo, con cualquier combinación de mayúsculas, y su contraseña
- **THEN** queda iniciada su sesión y recibe los datos de su propia cuenta, sin la contraseña

#### Scenario: Datos incorrectos

- **WHEN** alguien envía una contraseña errónea para una cuenta que existe, o cualquier contraseña para una que no existe
- **THEN** en ambos casos recibe 401 con el código `INVALID_CREDENTIALS` y el mensaje «Correo o contraseña incorrectos»

#### Scenario: Cuenta desactivada

- **WHEN** se envían el correo y la contraseña correcta de una cuenta desactivada
- **THEN** se responde 403 con el código `ACCOUNT_DISABLED` y no se inicia sesión

#### Scenario: Cuenta desactivada con contraseña errónea

- **WHEN** se envía una contraseña errónea para una cuenta desactivada
- **THEN** la respuesta es la misma que con datos incorrectos

### Requirement: Límite de intentos fallidos

El sistema SHALL imponer una espera de 15 minutos tras 5 fallos en 15 minutos con el mismo correo desde la misma dirección IP, y tras 30 fallos en 15 minutos desde una misma IP con cualquier correo. SHALL aplicar lo mismo exista o no la cuenta.

#### Scenario: Demasiados fallos con un correo

- **WHEN** se producen 5 fallos con el mismo correo e IP y se vuelve a intentar con la contraseña correcta antes de 15 minutos
- **THEN** se responde 429 con el código `TOO_MANY_ATTEMPTS` y el tiempo que falta, sin iniciar sesión

#### Scenario: Demasiados fallos desde una IP

- **WHEN** se producen 30 fallos desde una IP con correos distintos
- **THEN** los intentos siguientes desde esa IP reciben 429 con cualquier correo

#### Scenario: Otra persona no queda bloqueada

- **WHEN** alguien provoca la espera con un correo ajeno desde su IP
- **THEN** la dueña de la cuenta puede entrar desde otra IP

#### Scenario: Fin de la espera

- **WHEN** pasan los 15 minutos, aunque haya habido intentos durante la espera
- **THEN** se puede entrar con la contraseña correcta

#### Scenario: Entrada correcta antes del límite

- **WHEN** una persona falla 4 veces, entra correctamente y vuelve a fallar 4 veces
- **THEN** no se le impone la espera

#### Scenario: Intentos simultáneos

- **WHEN** se envían a la vez 20 intentos fallidos con el mismo correo e IP
- **THEN** solo 5 reciben 401 y los demás, 429

### Requirement: Duración de la sesión

La sesión SHALL caducar tras 12 horas sin uso o, si se eligió mantenerla iniciada, tras 30 días sin uso. SHALL caducar siempre a los 90 días de iniciarse. El uso puede registrarse con un margen de un minuto.

#### Scenario: Sesión normal sin uso

- **WHEN** pasan 12 horas sin uso en una sesión iniciada sin marcar la opción
- **THEN** la siguiente petición privada recibe 401 con el código `UNAUTHENTICATED`

#### Scenario: Sesión normal en uso

- **WHEN** una sesión normal se usa cada 11 horas
- **THEN** sigue siendo válida después de 24 horas

#### Scenario: Sesión mantenida

- **WHEN** una sesión iniciada con la opción marcada se usa tras 29 días
- **THEN** sigue siendo válida, y deja de serlo tras 30 días sin uso

#### Scenario: Máximo de 90 días

- **WHEN** pasan 90 días desde el inicio de una sesión mantenida que se usa a diario
- **THEN** deja de ser válida

#### Scenario: Cierre del navegador

- **WHEN** se inicia sesión sin marcar la opción y después marcándola
- **THEN** la primera cookie no tiene fecha de caducidad y la segunda sí

### Requirement: Sesiones simultáneas y cierre

El sistema SHALL admitir varias sesiones a la vez por cuenta y SHALL invalidar en el servidor la sesión que se cierra.

#### Scenario: Dos navegadores

- **WHEN** una persona entra desde dos navegadores y cierra la sesión en uno
- **THEN** el otro sigue dentro

#### Scenario: Cookie antigua

- **WHEN** se reutiliza la cookie de una sesión cerrada
- **THEN** se responde 401 con el código `UNAUTHENTICATED`

#### Scenario: Cerrar sin sesión

- **WHEN** se pide cerrar una sesión que ya había caducado
- **THEN** la operación termina correctamente

### Requirement: Protección de la sesión

El identificador de la sesión SHALL ser inaccesible para los programas de la página, SHALL enviarse solo por conexión cifrada cuando la sesión se inició con ella y SHALL NOT guardarse legible en la base de datos.

#### Scenario: Atributos de la cookie

- **WHEN** se inicia sesión por HTTPS
- **THEN** la cookie lleva `HttpOnly`, `Secure` y `SameSite=Strict`

#### Scenario: Identificador en la base de datos

- **WHEN** se consulta la tabla de sesiones
- **THEN** ninguno de sus valores sirve como cookie de sesión

### Requirement: Peticiones de otros sitios

El sistema SHALL rechazar las peticiones que modifican datos cuando el navegador declara que proceden de un origen distinto del de la aplicación.

#### Scenario: Origen ajeno

- **WHEN** una página de otro dominio envía una petición de modificación con la cookie de la persona
- **THEN** se responde 403 con el código `ORIGIN_NOT_ALLOWED` y no cambia nada

#### Scenario: Origen propio

- **WHEN** la petición procede de la propia web
- **THEN** se atiende con normalidad

### Requirement: Conexión cifrada

El sistema SHALL rechazar el inicio de sesión y las operaciones privadas por HTTP, salvo que se acceda por una dirección del propio equipo o la configuración lo permita expresamente.

#### Scenario: HTTP desde el propio equipo

- **WHEN** se entra por `http://127.0.0.1:3000` o `http://localhost:3000`
- **THEN** se puede iniciar sesión

#### Scenario: HTTP desde otro equipo

- **WHEN** se intenta entrar por `http://192.168.1.20:3000` sin el permiso de la configuración
- **THEN** se responde 403 con el código `HTTPS_REQUIRED` y un mensaje que remite a la configuración de HTTPS y del proxy, sin comprobar la contraseña

#### Scenario: HTTP permitido

- **WHEN** la configuración acepta el uso sin cifrar y se entra por esa misma dirección
- **THEN** se puede iniciar sesión

#### Scenario: Proxy HTTPS de confianza

- **WHEN** un proxy incluido en la configuración indica que la conexión original es HTTPS
- **THEN** se puede iniciar sesión y la cookie lleva `Secure`

#### Scenario: Proxy no declarado

- **WHEN** quien conecta no está en la configuración y envía cabeceras de proxy
- **THEN** no se tienen en cuenta ni para el cifrado ni para la dirección IP

### Requirement: Reglas de la contraseña

Toda contraseña elegida por una persona SHALL tener entre 12 y 128 caracteres, SHALL admitir cualquier carácter y SHALL NOT ser una de las más comunes ni coincidir con el correo o el nombre de la cuenta. SHALL NOT exigirse una mezcla de tipos de caracteres.

#### Scenario: Frase con espacios y acentos

- **WHEN** se elige «pinos y romero en otoño 🌲»
- **THEN** se acepta y sirve para entrar

#### Scenario: Demasiado corta o larga

- **WHEN** se elige una contraseña de 11 o de 129 caracteres
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y una explicación en español

#### Scenario: Contraseña previsible

- **WHEN** se elige una contraseña de la lista de comunes, el propio correo o el propio nombre, con cualquier combinación de mayúsculas
- **THEN** se responde 400 y se explica el motivo

#### Scenario: Almacenamiento

- **WHEN** dos cuentas eligen la misma contraseña
- **THEN** la base de datos guarda para cada una un valor distinto del que no se obtiene la contraseña

### Requirement: Cambio de contraseña

Una persona SHALL poder cambiar su contraseña indicando la actual. El cambio SHALL cerrar sus demás sesiones y conservar la que usa. Los fallos al indicar la actual SHALL limitarse a 5 en 15 minutos, con una espera de 15 minutos.

#### Scenario: Cambio correcto

- **WHEN** una persona con dos sesiones cambia su contraseña en una
- **THEN** esa sesión continúa, la otra deja de ser válida y solo sirve la contraseña nueva

#### Scenario: Contraseña actual errónea

- **WHEN** indica mal la contraseña actual
- **THEN** se responde 400 con el código `CURRENT_PASSWORD_INCORRECT` y la contraseña no cambia

#### Scenario: Demasiados fallos al cambiarla

- **WHEN** indica mal la contraseña actual 5 veces y lo intenta de nuevo
- **THEN** se responde 429 con el código `TOO_MANY_ATTEMPTS`

#### Scenario: Misma contraseña

- **WHEN** la nueva es igual a la actual
- **THEN** se responde 400 y se pide una distinta

### Requirement: Contraseña temporal

Quien entre con una contraseña temporal SHALL cambiarla antes de hacer cualquier otra cosa, salvo consultar su propia sesión o cerrarla. La temporal SHALL dejar de servir para entrar a los 7 días de generarse.

#### Scenario: Operación antes del cambio

- **WHEN** una persona entra con la temporal y pide otra operación privada directamente a la API
- **THEN** se responde 403 con el código `PASSWORD_CHANGE_REQUIRED`

#### Scenario: Después del cambio

- **WHEN** elige una contraseña nueva
- **THEN** accede con normalidad sin volver a entrar

#### Scenario: Temporal caducada

- **WHEN** se intenta entrar con la temporal correcta pasados 7 días
- **THEN** se responde 403 con el código `TEMPORARY_PASSWORD_EXPIRED` y se indica que se pida otra

### Requirement: Privacidad de los registros

El sistema SHALL NOT escribir en sus registros contraseñas, identificadores de sesión ni correos.

#### Scenario: Registros de una visita completa

- **WHEN** se crea una cuenta, se falla al entrar, se entra, se cambia la contraseña y se produce un correo repetido
- **THEN** los registros no contienen ninguno de esos correos, contraseñas ni identificadores

