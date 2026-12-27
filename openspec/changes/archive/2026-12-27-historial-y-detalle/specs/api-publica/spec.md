# Spec Delta

## MODIFIED Requirements

### Requirement: API versionada

La API SHALL publicar todas sus operaciones bajo el prefijo `/api/v1` y SHALL responder en JSON, salvo la página de documentación y las descargas de archivos. Los errores de una descarga SHALL usar también el formato común en JSON.

#### Scenario: Operación existente

- **WHEN** un cliente pide `GET /api/v1/health`
- **THEN** recibe una respuesta JSON

#### Scenario: Operación inexistente

- **WHEN** un cliente pide una ruta desconocida bajo `/api`
- **THEN** recibe un 404 en JSON con el código `NOT_FOUND` y no la página web

#### Scenario: Descarga de un archivo

- **WHEN** un cliente descarga una ruta en GPX
- **THEN** recibe el archivo con su tipo de contenido y, si la ruta no existe, un error en JSON
