# descarga-rutas Specification

## Purpose
Permite a cada persona llevarse sus rutas en formatos abiertos, o recuperar el archivo exacto que subió, sin depender de TolochaTracks-web.

## Requirements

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

### Requirement: Descarga del original

El sistema SHALL ofrecer el archivo original de cada ruta propia, idéntico byte a byte al que se subió. La web SHALL avisar, si es un GPX, de que incluye todas las rutas del archivo.

#### Scenario: Original idéntico

- **WHEN** se descarga el original de una ruta
- **THEN** es igual, byte a byte, al archivo importado

#### Scenario: Original con varias rutas

- **WHEN** la ruta procede de un GPX
- **THEN** la web indica junto a la descarga que el archivo incluye todas las rutas que tuviera

### Requirement: Archivos de descarga seguros

Las descargas SHALL enviarse como archivos adjuntos que el navegador no interpreta, con un nombre como el de la app: fecha y hora de inicio en la zona horaria de la cuenta, actividad e identificador, solo con caracteres seguros.

#### Scenario: Nombre del archivo

- **WHEN** se descarga una ruta cuyo identificador contiene espacios, acentos o barras
- **THEN** el nombre sigue el patrón `tolochatracks_AAAAMMDD_HHmm_actividad_id`, solo con letras sin acento, números, puntos, guiones y guiones bajos

#### Scenario: Original con contenido activo

- **WHEN** el original contiene código HTML
- **THEN** se descarga como adjunto, sin que el navegador lo interprete

### Requirement: Privacidad de las descargas

Las descargas SHALL estar disponibles solo para la cuenta propietaria.

#### Scenario: Descargar una ruta ajena

- **WHEN** una persona, aunque sea administradora, pide el GPX, el JSON o el original de una ruta de otra cuenta
- **THEN** recibe 404 con el código `NOT_FOUND`, igual que si no existiera

### Requirement: Descarga desde la web

El detalle SHALL ofrecer las tres descargas y SHALL explicar los fallos sin salir de la página.

#### Scenario: Descargar desde el detalle

- **WHEN** se pulsa una de las tres descargas
- **THEN** el navegador guarda el archivo con su nombre y la página sigue como estaba

#### Scenario: Fallo de la descarga

- **WHEN** la descarga falla
- **THEN** se ve el motivo y se puede repetir

### Requirement: Descargas grandes

El sistema SHALL preparar cualquier descarga sin dejar de responder a otras personas durante más de 5 segundos.

#### Scenario: Descarga de la ruta máxima

- **WHEN** se descarga en GPX y en JSON una ruta del tamaño máximo admitido
- **THEN** el estado del servicio responde en menos de 5 segundos mientras tanto

### Requirement: Aviso de los datos personales

La web SHALL avisar junto a las descargas, si la ruta tiene notas o etiquetas, de que el GPX y el JSON las incluyen.

#### Scenario: Ruta con notas

- **WHEN** se abre el detalle de una ruta con notas o etiquetas
- **THEN** se ve el aviso junto a las descargas

#### Scenario: Ruta sin notas ni etiquetas

- **WHEN** la ruta no tiene notas ni etiquetas
- **THEN** no se muestra el aviso

### Requirement: Descargas sin accesorios

Las descargas en GPX y en JSON SHALL NOT incluir los accesorios de la ruta ni ninguno de sus datos.

#### Scenario: Descargar una ruta con accesorios

- **WHEN** se descarga en GPX y en JSON una ruta con accesorios
- **THEN** ninguno de los archivos contiene su modelo, su tipo, su descripción ni su precio

#### Scenario: Importar en otra cuenta una ruta con accesorios

- **WHEN** se importa en otra cuenta el JSON descargado de una ruta con accesorios
- **THEN** no se crea ningún accesorio, y la ruta solo recibe los que esa cuenta tenga por defecto
