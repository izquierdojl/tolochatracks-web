# integracion-continua Specification

## Purpose
Garantiza que los cambios se comprueban antes de integrarse, que `main` equivale a lo publicado y que las dependencias se mantienen al día.

## Requirements

### Requirement: Ramas del repositorio

El repositorio público SHALL usar `dev` como rama predeterminada de integración y `main` como rama de publicación.

#### Scenario: Consultar el repositorio

- **WHEN** se consulta la configuración del repositorio
- **THEN** es público, existen `main` y `dev`, y la predeterminada es `dev`

### Requirement: Protección de main

La rama `main` SHALL aceptar cambios solo mediante PR con todas las comprobaciones obligatorias superadas, también para administradores, y SHALL NOT admitir envíos forzados ni su borrado.

#### Scenario: Configuración de la protección

- **WHEN** se consulta la protección de `main`
- **THEN** exige PR y las comprobaciones `calidad`, `integracion`, `navegador`, `imagen` y `version`, incluye a administradores e impide forzar y borrar

### Requirement: Comprobación mínima de integración

Cada envío a `dev` y cada PR hacia `dev` SHALL comprobar vulnerabilidades de producción, tipos, estilo, tests unitarios y compilación.

#### Scenario: Cambio correcto en dev

- **WHEN** se envía a `dev` un cambio que supera las comprobaciones
- **THEN** la CI mínima termina correctamente y no publica ninguna imagen

#### Scenario: Test fallido en dev

- **WHEN** se envía a `dev` un cambio con un test unitario que falla
- **THEN** la CI termina con error

### Requirement: Comprobación completa antes de publicar

Cada PR hacia `main` SHALL superar, además de la comprobación mínima, los tests con MariaDB, los tests de navegador y la construcción, el arranque y el escaneo de la imagen.

#### Scenario: PR a main

- **WHEN** se abre o actualiza un PR hacia `main`
- **THEN** se ejecutan todas las comprobaciones obligatorias sin publicar la imagen

#### Scenario: Imagen vulnerable

- **WHEN** la imagen contiene una vulnerabilidad alta o crítica con corrección disponible
- **THEN** la comprobación de la imagen falla

### Requirement: Versión nueva en cada publicación

Cada PR hacia `main` SHALL incluir una versión semántica superior a la última publicada e igual en todos los paquetes del proyecto.

#### Scenario: Versión superior

- **WHEN** la última versión publicada es 0.1.0 y el PR contiene 0.2.0 en todos los paquetes
- **THEN** la comprobación de versión termina correctamente

#### Scenario: Primera publicación

- **WHEN** no hay ninguna versión publicada
- **THEN** se acepta cualquier versión semántica válida

#### Scenario: Versión sin subir

- **WHEN** la versión del PR es igual o inferior a la publicada
- **THEN** la comprobación falla e indica ambas versiones

#### Scenario: Paquetes desincronizados

- **WHEN** un paquete tiene una versión distinta de la del proyecto
- **THEN** la comprobación falla y nombra el paquete

### Requirement: Publicación automática

Cada fusión en `main` SHALL publicar en GHCR la imagen con su número de versión y con `latest`, y SHALL crear la etiqueta y la release correspondientes.

#### Scenario: Fusión en main

- **WHEN** se fusiona un PR con la versión 0.2.0
- **THEN** quedan publicadas las imágenes `0.2.0` y `latest` con el mismo contenido, la etiqueta `v0.2.0` y su release

#### Scenario: Fallo antes de publicar

- **WHEN** la imagen no arranca o no supera el escaneo
- **THEN** no se publica la imagen ni se crean la etiqueta y la release

#### Scenario: Repetir una publicación incompleta

- **WHEN** se repite la publicación del mismo commit tras un fallo parcial
- **THEN** se completan los elementos que faltan sin error

#### Scenario: Versión ya publicada desde otro commit

- **WHEN** la etiqueta de la versión existe y apunta a otro commit
- **THEN** la publicación falla sin sustituir la imagen

### Requirement: Actualización semanal de dependencias

El repositorio SHALL revisar cada semana las dependencias de npm, GitHub Actions y Docker, y SHALL proponer las actualizaciones mediante PR hacia `dev`, sin fusionarlas automáticamente.

#### Scenario: Configuración semanal

- **WHEN** se revisa la configuración de actualizaciones
- **THEN** cubre los tres ámbitos con frecuencia semanal y dirige los PR a la rama predeterminada

#### Scenario: Alertas de seguridad

- **WHEN** se consulta la configuración de seguridad del repositorio
- **THEN** las alertas y las actualizaciones de seguridad de dependencias están activas

#### Scenario: Versiones LTS

- **WHEN** aparece una versión de Node o de MariaDB ajena a la línea LTS en uso
- **THEN** no se propone automáticamente
