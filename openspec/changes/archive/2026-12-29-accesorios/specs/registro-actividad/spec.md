# Spec Delta

## ADDED Requirements

### Requirement: Registro de los accesorios

El sistema SHALL anotar que se crea, edita, retira, reactiva o elimina un accesorio, que cambia su foto, que se renombra, une o elimina un tipo, y que se añade o quita en varias rutas, con las que hayan cambiado. SHALL guardar el cambio y su entrada juntos o ninguno. SHALL NOT guardar precios, descripciones ni imágenes: de un precio o una descripción, solo que han cambiado.

#### Scenario: Vida de un accesorio

- **WHEN** se crea un accesorio, se cambian su modelo y su precio, se retira, se reactiva y se elimina
- **THEN** hay cinco entradas con su modelo; la edición muestra el modelo anterior y el nuevo e indica que cambió el precio, y ninguna contiene importes

#### Scenario: Sustitución en el registro

- **WHEN** unas zapatillas sustituyen a otras como uso por defecto
- **THEN** la entrada indica cuáles han dejado de serlo

#### Scenario: Lote de accesorios en el registro

- **WHEN** se añade un accesorio a tres rutas y una ya lo tenía, y después se añade otro a 140 rutas anteriores
- **THEN** hay dos entradas, con 2 y 140 rutas, y los modelos añadidos

#### Scenario: Tipos en el registro

- **WHEN** se renombra un tipo, se une con otro y se elimina el resultante
- **THEN** hay tres entradas con los nombres y el número de accesorios afectados

#### Scenario: Sin cambios en accesorios

- **WHEN** se guarda un accesorio igual que estaba, se quita una foto que no había o un lote no cambia ninguna ruta
- **THEN** no se crea ninguna entrada

#### Scenario: Accesorios por defecto en el registro

- **WHEN** una ruta importada recibe un accesorio por defecto
- **THEN** solo existe la entrada de la importación

#### Scenario: Fallo al anotar un accesorio

- **WHEN** no se puede guardar la entrada de un cambio en un accesorio
- **THEN** se responde con un error y no cambia nada

#### Scenario: Lote de accesorios de rutas eliminadas

- **WHEN** se eliminan definitivamente todas las rutas de una entrada de accesorios en lote
- **THEN** la entrada conserva solo la fecha y la actividad de cada una

#### Scenario: Filtrar por accesorios

- **WHEN** se filtra el registro por el tipo «Accesorios»
- **THEN** solo se ven esas entradas, cada una con una frase en español

## MODIFIED Requirements

### Requirement: Entradas del registro

El sistema SHALL anotar en el registro de la cuenta afectada cada operación de importación, rutas, etiquetas, accesorios, acceso, cuenta y descarga descrita en esta especificación, con su instante, su tipo, lo ocurrido, su origen y si fue un error. Una operación sobre varias rutas SHALL ser una sola entrada con el detalle de cada una.

#### Scenario: Operación en lote

- **WHEN** se envían 40 rutas a la papelera en una petición
- **THEN** hay una sola entrada, que indica 40 rutas y permite consultar cuáles

#### Scenario: Registro inicial

- **WHEN** se actualiza una instalación que ya tenía rutas
- **THEN** el registro de cada cuenta está vacío

### Requirement: Registro de los cambios en rutas

El sistema SHALL anotar la edición de una ruta, su envío a la papelera, su restauración y su eliminación definitiva. De una edición SHALL guardar el valor anterior y el nuevo del nombre, la actividad, las etiquetas y los modelos de los accesorios que hayan cambiado; de las notas, SHALL guardar solo que han cambiado.

#### Scenario: Editar una ruta

- **WHEN** se cambian a la vez el nombre, la actividad, las etiquetas y las notas de una ruta
- **THEN** la entrada muestra el antes y el después de los tres primeros, indica que cambiaron las notas y no contiene su texto

#### Scenario: Guardar sin cambios

- **WHEN** se guarda una ruta con los mismos datos que tenía
- **THEN** no se crea ninguna entrada

#### Scenario: Papelera y restauración

- **WHEN** se envía una ruta a la papelera, se restaura, se vuelve a enviar y se vacía la papelera
- **THEN** hay una entrada por cada una de las cuatro operaciones

#### Scenario: Edición rechazada

- **WHEN** una edición no es válida o la ruta no existe
- **THEN** no se crea ninguna entrada

#### Scenario: Cambiar los accesorios de una ruta

- **WHEN** se corrige la actividad de una ruta y eso cambia sus accesorios automáticos
- **THEN** hay una sola entrada, con el antes y el después de la actividad y de los accesorios

#### Scenario: Accesorios con el mismo modelo

- **WHEN** se sustituye en una ruta un accesorio por otro distinto con el mismo modelo
- **THEN** la entrada indica que han cambiado los accesorios
