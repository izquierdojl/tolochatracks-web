# api-publica Specification

## Purpose
Define el contrato común de la API de TolochaTracks para que la web y los futuros clientes, como la app Flutter, la usen de forma predecible.

## Requirements

### Requirement: API versionada

La API SHALL publicar todas sus operaciones bajo el prefijo `/api/v1` y SHALL responder en JSON, salvo la página de documentación.

#### Scenario: Operación existente

- **WHEN** un cliente pide `GET /api/v1/health`
- **THEN** recibe una respuesta JSON

#### Scenario: Operación inexistente

- **WHEN** un cliente pide una ruta desconocida bajo `/api`
- **THEN** recibe un 404 en JSON con el código `NOT_FOUND` y no la página web

### Requirement: Estado del servicio

La API SHALL informar en `GET /api/v1/health`, sin autenticación, de su estado, su versión y la disponibilidad de la base de datos.

#### Scenario: Servicio disponible

- **WHEN** la base de datos responde
- **THEN** la API devuelve 200 con el estado `ok` y la versión de la aplicación

#### Scenario: Base de datos caída

- **WHEN** la base de datos deja de responder con la aplicación en marcha
- **THEN** la API devuelve 503 con el estado `degraded` en menos de 5 segundos, sin detenerse

#### Scenario: Base de datos recuperada

- **WHEN** la base de datos vuelve a responder tras una caída
- **THEN** la API vuelve a devolver 200 sin reiniciar la aplicación

### Requirement: Formato de error único

La API SHALL devolver todos los errores con un código estable, un mensaje en español y, si procede, los detalles de cada campo no válido.

#### Scenario: Datos no válidos

- **WHEN** una petición no cumple el formato esperado
- **THEN** la API devuelve 400 con el código `VALIDATION_ERROR` y, para cada campo afectado, una explicación en español

#### Scenario: JSON mal formado

- **WHEN** el cuerpo de la petición no es un JSON válido
- **THEN** la API devuelve 400 con el código `INVALID_JSON`

#### Scenario: Error inesperado

- **WHEN** se produce un fallo interno
- **THEN** la API devuelve 500 con el código `INTERNAL_ERROR`, sin trazas, consultas ni datos de configuración

### Requirement: Documentación de la API

La API SHALL ofrecer su descripción en OpenAPI 3.1 y una página para consultarla, sin cargar recursos de terceros.

#### Scenario: Descripción OpenAPI

- **WHEN** un cliente pide `GET /api/v1/openapi.json`
- **THEN** recibe un documento OpenAPI 3.1 válido con la versión de la aplicación

#### Scenario: Documentación completa

- **WHEN** se comparan las operaciones publicadas con el documento OpenAPI
- **THEN** todas las operaciones de `/api/v1` están descritas

#### Scenario: Página de consulta

- **WHEN** una persona abre `/api/v1/docs`
- **THEN** ve la documentación navegable sin que se pidan recursos a otros dominios
