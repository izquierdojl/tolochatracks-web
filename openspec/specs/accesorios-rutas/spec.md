# accesorios-rutas Specification

## Purpose
Relaciona los accesorios de cada persona con sus rutas, a mano o de forma automática, para que su uso refleje lo que de verdad llevó en cada salida.

## Requirements

### Requirement: Accesorios de una ruta

Una ruta SHALL poder tener varios accesorios de su misma cuenta, también del mismo tipo. El detalle y el listado de la API SHALL indicar los de cada ruta, por orden alfabético del modelo, y si cada uno se puso de forma automática o a mano.

#### Scenario: Varios accesorios en una ruta

- **WHEN** se ponen a mano en una ruta dos zapatillas del mismo tipo y unos bastones
- **THEN** la ruta tiene los tres, y cuenta como salida de cada uno

#### Scenario: Accesorio ajeno en una ruta propia

- **WHEN** se pone en una ruta propia un accesorio de otra cuenta, en la edición o en un lote
- **THEN** se responde 404 con el código `NOT_FOUND`, igual que si no existiera, y no cambia nada

### Requirement: Asignación automática

El sistema SHALL asignar por sí solo a una ruta los accesorios usados por defecto en su actividad, salvo los retirados y los adquiridos después del día de la ruta en la zona horaria de la cuenta. SHALL hacerlo solo al importarla como nueva y al corregir su actividad. Cambiar el uso por defecto SHALL NOT cambiar las rutas que ya existen.

#### Scenario: Accesorios de su actividad

- **WHEN** hay unas zapatillas por defecto para correr y unos bastones para senderismo, y se importa una ruta de correr
- **THEN** la ruta recibe solo las zapatillas, indicadas como automáticas

#### Scenario: Ruta anterior a la adquisición

- **WHEN** se importa una ruta del día anterior a la adquisición de un accesorio por defecto y otra de ese mismo día
- **THEN** solo la segunda lo recibe

#### Scenario: Cambiar después el uso por defecto

- **WHEN** se quita el uso por defecto a un accesorio que ya está en varias rutas
- **THEN** esas rutas lo conservan y las que se importen después no lo reciben

### Requirement: Accesorios en lote

La API SHALL permitir añadir y quitar accesorios en un lote de 1 a 100 rutas propias, sin tocar los demás de cada una. El lote SHALL aplicarse entero o no aplicarse.

#### Scenario: Añadir y quitar accesorios

- **WHEN** en tres rutas se añaden unas zapatillas y se quitan otras
- **THEN** las tres tienen las primeras, puestas a mano, ninguna tiene las segundas y conservan los demás

#### Scenario: Accesorio que ya estaba

- **WHEN** se añade un accesorio a una ruta que ya lo tenía de forma automática
- **THEN** sigue una sola vez y como automático

#### Scenario: Ruta no disponible en el lote de accesorios

- **WHEN** una de las rutas no existe, es de otra cuenta o está en la papelera
- **THEN** se responde 409 con el código `ROUTES_UNAVAILABLE`, sin indicar cuál, y no cambia ninguna

#### Scenario: Lote de accesorios no válido

- **WHEN** se envían 101 rutas, ningún accesorio que añadir ni quitar, o el mismo accesorio para añadir y quitar
- **THEN** se responde 400 con el código `VALIDATION_ERROR`

### Requirement: Accesorio retirado en una ruta

Un accesorio retirado SHALL poder añadirse a rutas del día de su retirada o anteriores, y SHALL NOT añadirse a rutas posteriores. Las rutas que ya lo tenían SHALL conservarlo, sea cual sea su día.

#### Scenario: Ruta posterior a la retirada

- **WHEN** se añade un accesorio retirado a una ruta posterior a su retirada, en la edición o en un lote
- **THEN** se responde 409 con el código `ACCESSORY_RETIRED` y no cambia nada

#### Scenario: Ruta anterior a la retirada

- **WHEN** se añade a una ruta del mismo día de su retirada
- **THEN** la ruta lo recibe

#### Scenario: Retirado que ya estaba

- **WHEN** se retira un accesorio con una fecha anterior a una ruta que lo tiene, y después se guardan otros cambios de esa ruta
- **THEN** la ruta se guarda y lo conserva

### Requirement: Añadir a rutas anteriores

La API SHALL permitir añadir un accesorio, a petición expresa, a todas las rutas del historial de unas actividades desde un día, y SHALL permitir consultar antes cuántas lo recibirían. Las que ya lo tengan SHALL NOT cambiar ni contarse. Si está retirado, SHALL llegar solo hasta el día de su retirada.

#### Scenario: Contar y añadir

- **WHEN** 150 rutas de correr cumplen la fecha y 10 de ellas ya lo tienen
- **THEN** la consulta indica 140 y, al añadirlo, las 140 lo reciben como puesto a mano y se responde con ese número

#### Scenario: Rutas que no cumplen

- **WHEN** hay rutas de otras actividades, de un día anterior al indicado en la zona horaria de la cuenta o en la papelera
- **THEN** no cambian ni se cuentan

#### Scenario: Rutas anteriores de un retirado

- **WHEN** se añade un accesorio retirado y hay rutas posteriores a su retirada
- **THEN** esas rutas no lo reciben

#### Scenario: Rutas anteriores de otra cuenta

- **WHEN** se pide con un accesorio de otra cuenta, o hay rutas ajenas que cumplirían
- **THEN** en el primer caso se responde 404 con el código `NOT_FOUND`, y las rutas ajenas nunca se cuentan ni cambian

### Requirement: Accesorios en el detalle

La web SHALL mostrar en el detalle los accesorios de la ruta, con un enlace a su ficha, y SHALL permitir cambiarlos al editarla. SHALL ofrecer los que están en uso y los retirados que admita el día de la ruta, identificados como tales.

#### Scenario: Ver y cambiar los accesorios

- **WHEN** se edita una ruta, se quita un accesorio, se elige otro y se guarda
- **THEN** el detalle muestra el cambio sin recargar, y las cifras de ambos accesorios lo reflejan al abrir su página

#### Scenario: Aviso al cambiar la actividad

- **WHEN** en el formulario se cambia la actividad de caminar a correr
- **THEN** la selección cambia los accesorios automáticos por los de correr, conserva los puestos a mano y un aviso anunciado indica cuáles se han quitado y añadido, antes de guardar

#### Scenario: Ruta sin accesorios

- **WHEN** la ruta no tiene accesorios o la cuenta no tiene ninguno
- **THEN** se indica y, en el segundo caso, el formulario enlaza con la página para crearlos

### Requirement: Accesorios desde el historial

La web SHALL permitir añadir y quitar accesorios a las rutas seleccionadas en el historial, en la lista y en las tarjetas.

#### Scenario: Cambiar los accesorios de la selección

- **WHEN** se seleccionan tres rutas, se pulsa «Accesorios», se añade uno y se quita otro
- **THEN** las tres quedan cambiadas y se anuncia

#### Scenario: Fallo en el lote desde la web

- **WHEN** la API rechaza el lote
- **THEN** se ve el motivo en el diálogo, no cambia ninguna ruta y se conserva la selección

### Requirement: Rutas anteriores en la web

La ficha SHALL ofrecer «Añadir a rutas anteriores», con la fecha de adquisición y las actividades por defecto ya elegidas, ambas editables. SHALL mostrar cuántas rutas lo recibirían y SHALL aplicarlo solo si se confirma.

#### Scenario: Confirmar las rutas anteriores

- **WHEN** se abre, se cambia la fecha y se confirma
- **THEN** el número se actualiza con la fecha, y al terminar se anuncia cuántas rutas lo han recibido y cambian las cifras de la ficha

#### Scenario: Ninguna ruta anterior

- **WHEN** ninguna ruta cumple lo elegido, o no hay ninguna actividad elegida
- **THEN** se indica y no se puede confirmar
