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

La rama `main` SHALL aceptar cambios solo mediante PR con el resultado único de la comprobación completa superado, también para administradores, y SHALL NOT admitir envíos forzados ni su borrado.

#### Scenario: Configuración de la protección

- **WHEN** se consulta la protección de `main`
- **THEN** exige PR y la comprobación `ci-ok`, incluye a administradores e impide forzar y borrar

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

- **WHEN** se repite la publicación del mismo commit tras un fallo parcial y no se ha publicado después otra versión
- **THEN** se completan los elementos que faltan sin error

#### Scenario: Relanzar a mano

- **WHEN** una persona lanza la publicación a mano desde `main`
- **THEN** se publica el último commit de `main` con las mismas condiciones que al fusionar

#### Scenario: Lanzamiento desde otra rama

- **WHEN** una persona lanza la publicación a mano desde una rama distinta de `main`
- **THEN** termina con error sin construir ni publicar nada

#### Scenario: Versión ya publicada desde otro commit

- **WHEN** la etiqueta de la versión existe y apunta a otro commit
- **THEN** la publicación falla sin sustituir la imagen

### Requirement: Actualización semanal de dependencias

El repositorio SHALL revisar cada semana las dependencias de npm, GitHub Actions y Docker, y SHALL proponer las actualizaciones mediante PR hacia `dev`.

#### Scenario: Configuración semanal

- **WHEN** se revisa la configuración de actualizaciones
- **THEN** cubre los tres ámbitos con frecuencia semanal y dirige los PR a la rama predeterminada

#### Scenario: Alertas de seguridad

- **WHEN** se consulta la configuración de seguridad del repositorio
- **THEN** las alertas y las actualizaciones de seguridad de dependencias están activas

#### Scenario: Versiones LTS

- **WHEN** aparece una versión de Node o de MariaDB ajena a la línea LTS en uso
- **THEN** no se propone automáticamente

### Requirement: Resultado único de la comprobación

La CI SHALL resumir en un único resultado las comprobaciones que corresponden a cada caso, y SHALL darlo por correcto solo si todas ellas se han ejecutado y han terminado bien. El resultado de `main` SHALL distinguirse del de `dev`.

#### Scenario: Todas las comprobaciones correctas

- **WHEN** terminan bien las cinco comprobaciones de un PR hacia `main`
- **THEN** `ci-ok` termina correctamente

#### Scenario: Comprobación fallida, cancelada u omitida

- **WHEN** una comprobación exigida en ese caso falla, se cancela o no se ejecuta
- **THEN** el resultado único termina con error y la nombra

#### Scenario: Resultado de dev

- **WHEN** se comprueba un envío a `dev` o un PR hacia `dev`
- **THEN** el resultado se llama `ci-dev-ok` y no sirve para fusionar en `main` ni para publicar

### Requirement: Comprobación de main tras la fusión

Cada commit fusionado en `main` SHALL comprobarse con la comprobación mínima, los tests con MariaDB y los tests de navegador, y otra fusión posterior SHALL NOT cancelar esa comprobación.

#### Scenario: Commit fusionado

- **WHEN** se fusiona un PR en `main`
- **THEN** se ejecutan esas comprobaciones sobre el commit resultante y `ci-ok` recoge su resultado

#### Scenario: Dos fusiones seguidas

- **WHEN** se fusiona otro PR mientras se comprueba el anterior
- **THEN** ambas comprobaciones terminan

### Requirement: Publicación condicionada a la comprobación

La publicación SHALL esperar a que `ci-ok` termine correctamente en el commit que se publica, con un límite de 20 minutos, y SHALL NOT construir ni publicar nada en otro caso.

#### Scenario: Comprobación correcta

- **WHEN** `ci-ok` termina correctamente en el commit de `main`
- **THEN** la publicación continúa

#### Scenario: Comprobación con error

- **WHEN** `ci-ok` termina en el commit con un resultado distinto de correcto
- **THEN** la publicación falla sin construir la imagen

#### Scenario: Comprobación sin terminar

- **WHEN** pasan 20 minutos sin que `ci-ok` haya terminado
- **THEN** la publicación falla sin construir la imagen e indica que se agotó la espera

### Requirement: Orden de las publicaciones

Las publicaciones SHALL ejecutarse de una en una sin cancelar las que esperan, y SHALL NOT hacer retroceder `latest` a una versión anterior a la última publicada.

#### Scenario: Varias publicaciones en espera

- **WHEN** se fusionan varios PR en `main` mientras hay una publicación en marcha
- **THEN** ninguna de las que esperan se cancela por la llegada de otra

#### Scenario: Versión anterior a la publicada

- **WHEN** se repite la publicación de la 0.3.0 y la última publicada es la 0.4.0
- **THEN** la publicación falla antes de construir la imagen, indica ambas versiones y `latest` no cambia

### Requirement: Fusión automática de dependencias

Los PR de Dependabot hacia `dev` que solo contengan actualizaciones menores o de parche de npm SHALL fusionarse sin intervención cuando superen la comprobación mínima, los tests con MariaDB y los de navegador. Los demás SHALL quedar abiertos para que los revise una persona.

#### Scenario: Actualización menor de npm

- **WHEN** Dependabot propone una actualización menor o de parche de npm y las tres comprobaciones terminan bien
- **THEN** el PR se fusiona en `dev`

#### Scenario: Comprobación fallida en una actualización

- **WHEN** alguna de las tres comprobaciones no termina bien
- **THEN** el PR queda abierto

#### Scenario: Actualización que requiere revisión

- **WHEN** la actualización es de versión mayor, no indica el tipo de alguna dependencia o es de GitHub Actions, Docker o MariaDB
- **THEN** el PR queda abierto sin fusionarse automáticamente

#### Scenario: PR de una persona

- **WHEN** una persona abre un PR hacia `dev`
- **THEN** no se fusiona automáticamente

#### Scenario: Commits ajenos a Dependabot

- **WHEN** un PR de Dependabot contiene algún commit que no es suyo o cuya firma no está verificada
- **THEN** el PR queda abierto sin fusionarse automáticamente

#### Scenario: Cambios durante la espera

- **WHEN** el PR recibe otro commit mientras se espera su comprobación
- **THEN** no se fusiona con el resultado del commit anterior
