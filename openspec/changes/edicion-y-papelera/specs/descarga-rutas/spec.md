# Spec Delta

## ADDED Requirements

### Requirement: Aviso de los datos personales

La web SHALL avisar junto a las descargas, si la ruta tiene notas o etiquetas, de que el GPX y el JSON las incluyen.

#### Scenario: Ruta con notas

- **WHEN** se abre el detalle de una ruta con notas o etiquetas
- **THEN** se ve el aviso junto a las descargas

#### Scenario: Ruta sin notas ni etiquetas

- **WHEN** la ruta no tiene notas ni etiquetas
- **THEN** no se muestra el aviso

## MODIFIED Requirements

### Requirement: Descarga en GPX

El sistema SHALL ofrecer cada ruta propia en GPX 1.1, con todos los puntos guardados, sus horas, sus altitudes y un segmento por tramo. SHALL incluir el nombre, las notas como descripción y las etiquetas como palabras clave, si los tiene.

#### Scenario: GPX completo

- **WHEN** se descarga en GPX una ruta con pausas y puntos imprecisos
- **THEN** el archivo es un GPX 1.1 válido con todos los puntos, un segmento por tramo y el tipo de actividad que usa la app

#### Scenario: Volver a importar el GPX

- **WHEN** se importa en otra cuenta el GPX descargado de una ruta que procede de un GPX
- **THEN** se obtienen el mismo nombre, la misma actividad y las mismas cifras

#### Scenario: Nombre con caracteres especiales

- **WHEN** el nombre de la ruta contiene `<`, `&`, comillas o caracteres que XML no admite
- **THEN** el GPX sigue siendo válido

#### Scenario: Notas y etiquetas en el GPX

- **WHEN** se descarga en GPX una ruta con notas de varias líneas y dos etiquetas
- **THEN** el archivo es un GPX 1.1 válido con las notas en la descripción del track y las etiquetas, separadas por comas, en las palabras clave

#### Scenario: Ruta sin datos personales en GPX

- **WHEN** la ruta no tiene notas ni etiquetas
- **THEN** el GPX no incluye descripción ni palabras clave

### Requirement: Descarga en JSON

El sistema SHALL ofrecer cada ruta propia en el formato 3 de la app, con todos los puntos guardados y sus datos, y con el nombre, las notas y las etiquetas si los tiene. Si la ruta no tiene identificador de la app, SHALL generar uno que sea siempre el mismo para ese recorrido.

#### Scenario: Volver a importar el JSON

- **WHEN** se importa en otra cuenta el JSON descargado de una ruta que procede de un JSON
- **THEN** se obtienen el mismo identificador de la app, los mismos puntos y las mismas cifras

#### Scenario: JSON de una ruta importada desde GPX

- **WHEN** se descarga dos veces en JSON una ruta que procede de un GPX
- **THEN** ambos archivos tienen el mismo identificador y se pueden importar

#### Scenario: Datos personales de ida y vuelta

- **WHEN** se importa en otra cuenta el JSON descargado de una ruta con nombre, notas, etiquetas y actividad corregida
- **THEN** se obtienen los mismos datos y las mismas cifras

#### Scenario: Compatible con la app

- **WHEN** se comparan los campos del JSON con los que lee la app
- **THEN** están todos, con el formato 3, y los datos personales solo aparecen como campos añadidos
