# Spec Delta

## ADDED Requirements

### Requirement: Acceso declarado por operación

Cada operación de la API SHALL declarar quién puede usarla, y esa condición SHALL figurar en su documentación. Solo SHALL ser públicos el estado del servicio, la documentación, el inicio y el cierre de sesión, y la consulta de la sesión propia.

#### Scenario: Operación privada sin sesión

- **WHEN** se pide sin sesión cualquier operación que no sea pública
- **THEN** se responde 401 con el código `UNAUTHENTICATED`, antes de validar los datos enviados

#### Scenario: Operaciones públicas

- **WHEN** se comparan las operaciones públicas publicadas con esa lista
- **THEN** no hay ninguna más

#### Scenario: Acceso en la documentación

- **WHEN** se consulta el documento OpenAPI
- **THEN** cada operación privada indica que requiere sesión y las de administración lo mencionan

### Requirement: Respuestas privadas sin caché

La API SHALL indicar que las respuestas de las operaciones privadas y de sesión no se guarden en ninguna caché.

#### Scenario: Datos de una cuenta

- **WHEN** una persona consulta datos de su cuenta
- **THEN** la respuesta lleva `Cache-Control: no-store`

## MODIFIED Requirements

### Requirement: Formato de error único

La API SHALL devolver todos los errores con un código estable, un mensaje en español y, si procede, los detalles de cada campo no válido.

#### Scenario: Datos no válidos

- **WHEN** una petición no cumple el formato esperado
- **THEN** la API devuelve 400 con el código `VALIDATION_ERROR` y, para cada campo afectado, una explicación en español

#### Scenario: JSON mal formado

- **WHEN** el cuerpo de la petición no es un JSON válido
- **THEN** la API devuelve 400 con el código `INVALID_JSON`

#### Scenario: Dirección mal codificada

- **WHEN** un parámetro de la dirección contiene una secuencia no válida, como `%ZZ`
- **THEN** la API devuelve 400 con el código `BAD_REQUEST`

#### Scenario: Error inesperado

- **WHEN** se produce un fallo interno
- **THEN** la API devuelve 500 con el código `INTERNAL_ERROR`, sin trazas, consultas ni datos de configuración
