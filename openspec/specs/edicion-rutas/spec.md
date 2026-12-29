# edicion-rutas Specification

## Purpose

Permite a cada persona corregir y completar los datos de sus rutas, como el nombre, las notas o la actividad, sin alterar los puntos grabados.

## Requirements

### Requirement: Editar los datos de una ruta

La API SHALL permitir cambiar el nombre, de hasta 200 caracteres, las notas, de hasta 5.000, la actividad, las etiquetas y los accesorios de una ruta propia. Cada petición SHALL cambiar solo los campos que incluya.

#### Scenario: Cambiar un solo campo

- **WHEN** se envía solo el nombre de una ruta con notas y etiquetas
- **THEN** cambia el nombre y se conservan las notas, las etiquetas y la actividad

#### Scenario: Vaciar nombre y notas

- **WHEN** se envían el nombre y las notas vacíos o solo con espacios
- **THEN** la ruta queda sin nombre propio y sin notas

#### Scenario: Notas con varias líneas

- **WHEN** se guardan unas notas con saltos de línea, acentos, emojis y texto con aspecto de HTML
- **THEN** se leen igual y la web las muestra como texto

#### Scenario: Datos demasiado largos

- **WHEN** el nombre o las notas superan su límite
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y el campo afectado, y no cambia nada

#### Scenario: Petición sin cambios o con campos desconocidos

- **WHEN** la petición no incluye ningún campo o incluye uno que no se puede editar, como el inicio
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y no cambia nada

#### Scenario: Cambios a la vez

- **WHEN** dos pestañas guardan a la vez, una el nombre y otra las notas
- **THEN** se conservan ambos cambios

#### Scenario: Cambiar solo los accesorios

- **WHEN** se envía solo la lista de accesorios de una ruta que tenía uno automático y otro puesto a mano, conservando el automático y añadiendo uno nuevo
- **THEN** la ruta queda exactamente con esa lista, el que se conserva sigue siendo automático, el nuevo consta como puesto a mano y no cambia nada más

### Requirement: Corregir la actividad

Al cambiar la actividad, el sistema SHALL recalcular las cifras y la miniatura a partir de todos los puntos guardados, y SHALL recordar que la persona la ha corregido. SHALL NOT cambiar los puntos ni el archivo original. SHALL sustituir los accesorios automáticos por los de la nueva actividad y conservar los puestos a mano, salvo que la petición indique la lista de accesorios.

#### Scenario: Cifras recalculadas

- **WHEN** se cambia de caminar a bicicleta una ruta con tramos a 20 km/h
- **THEN** las cifras del listado y del detalle son las que se obtendrían al importar el mismo archivo con la actividad bicicleta

#### Scenario: Ida y vuelta

- **WHEN** se cambia la actividad y después se vuelve a la anterior
- **THEN** las cifras son las del principio

#### Scenario: Misma actividad

- **WHEN** se guarda la actividad que la ruta ya tenía
- **THEN** no cambian las cifras ni se da la actividad por corregida

#### Scenario: Reemplazo durante el cambio

- **WHEN** la ruta se reemplaza por otro archivo mientras se cambia su actividad
- **THEN** las cifras guardadas corresponden a los puntos y a la actividad que quedan en la ruta

#### Scenario: Accesorios al corregir la actividad

- **WHEN** se corrige de caminar a correr, sin indicar accesorios, una ruta con unas botas automáticas y un reloj puesto a mano, y hay unas zapatillas por defecto para correr
- **THEN** queda con las zapatillas, automáticas, y con el reloj, sin las botas

#### Scenario: Accesorio por defecto que ya estaba a mano

- **WHEN** el accesorio por defecto de la nueva actividad ya estaba en la ruta puesto a mano
- **THEN** sigue una sola vez y como puesto a mano

#### Scenario: Actividad y accesorios a la vez

- **WHEN** se envían la nueva actividad y una lista de accesorios
- **THEN** la ruta queda exactamente con esa lista, y constan como automáticos solo los que son por defecto de la nueva actividad y no estaban puestos a mano

#### Scenario: Misma actividad con accesorios

- **WHEN** se guarda la actividad que la ruta ya tenía y han cambiado los accesorios por defecto
- **THEN** los accesorios de la ruta no cambian

### Requirement: Privacidad de la edición

Solo la cuenta propietaria SHALL poder editar una ruta. Los registros SHALL NOT contener nombres, notas ni etiquetas.

#### Scenario: Editar una ruta ajena

- **WHEN** una persona, aunque sea administradora, edita una ruta de otra cuenta
- **THEN** recibe 404 con el código `NOT_FOUND`, igual que si no existiera, y la ruta no cambia

#### Scenario: Registros de una edición

- **WHEN** se edita una ruta y la base de datos falla al guardarla
- **THEN** los registros no contienen el nombre, las notas ni las etiquetas enviados

### Requirement: Edición en la página

El detalle SHALL mostrar las notas, las etiquetas y los accesorios de la ruta y SHALL permitir editar los cinco datos en un formulario con «Guardar» y «Cancelar».

#### Scenario: Guardar los cambios

- **WHEN** se cambian los datos y se pulsa «Guardar»
- **THEN** la página muestra los datos y las cifras nuevos sin recargar, y el historial también al volver

#### Scenario: Cancelar

- **WHEN** se pulsa «Cancelar» después de cambiar algo
- **THEN** no se guarda nada y se ven los datos anteriores

#### Scenario: Fallo al guardar

- **WHEN** falla la petición al guardar
- **THEN** se ve el motivo y se conserva lo escrito para repetir

#### Scenario: Salir con cambios sin guardar

- **WHEN** se intenta cerrar o recargar la página con cambios sin guardar
- **THEN** el navegador pide confirmación

#### Scenario: Edición accesible

- **WHEN** se edita una ruta solo con el teclado a 360 píxeles de ancho
- **THEN** se pueden cambiar todos los campos, guardar y cancelar con el foco visible y sin desplazamiento horizontal
