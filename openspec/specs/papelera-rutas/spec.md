# papelera-rutas Specification

## Purpose

Permite a cada persona borrar rutas con 30 días para arrepentirse, o hacerlas desaparecer del todo cuando lo decida.

## Requirements

### Requirement: Enviar a la papelera

La API SHALL permitir enviar a la papelera un lote de 1 a 100 rutas propias. El lote SHALL aplicarse entero o no aplicarse. Cada ruta SHALL conservar sus puntos, su archivo original, su nombre, sus notas, sus etiquetas, sus accesorios y su actividad.

#### Scenario: Enviar varias rutas

- **WHEN** se envían tres rutas a la papelera
- **THEN** las tres aparecen en ella, con la fecha en que se borraron y la fecha en que caducan, 30 días después

#### Scenario: Ruta no disponible al borrar

- **WHEN** una de las rutas no existe, es de otra cuenta o ya está en la papelera
- **THEN** se responde 409 con el código `ROUTES_UNAVAILABLE`, sin indicar cuál, y no cambia ninguna

#### Scenario: Accesorios de una ruta restaurada

- **WHEN** se envía a la papelera una ruta con dos accesorios, uno de ellos se elimina y se restaura la ruta
- **THEN** vuelve con el accesorio que queda, y con la misma indicación de si era automático

### Requirement: Rutas en la papelera

Una ruta en la papelera SHALL NOT aparecer en el listado, los totales ni el calendario. Toda operación sobre ella que no sea de la papelera o de la importación SHALL responder como si no existiera.

#### Scenario: Fuera del historial

- **WHEN** se envía a la papelera una de las dos rutas de un día
- **THEN** la lista, los totales y el calendario solo cuentan la otra

#### Scenario: Operaciones sobre una ruta borrada

- **WHEN** se piden las cifras, el trazado o las descargas de una ruta de la papelera, o se intenta editarla o reemplazarla
- **THEN** se recibe 404 con el código `NOT_FOUND`

### Requirement: Consultar la papelera

La API SHALL devolver las rutas de la papelera, desde la borrada más recientemente y por páginas de 25, con su número total y, de cada una, los datos del listado, su origen y sus fechas de borrado y de caducidad.

#### Scenario: Páginas de la papelera

- **WHEN** se borran 30 rutas en un mismo lote y se piden todas las páginas
- **THEN** se reciben 25 y 5 rutas, sin repetir ni omitir ninguna, y un total de 30

#### Scenario: Papelera vacía

- **WHEN** no hay rutas en la papelera
- **THEN** se recibe una lista vacía con un total de 0

### Requirement: Restaurar

La API SHALL permitir restaurar un lote de 1 a 100 rutas de la papelera, entero o nada. Cada ruta SHALL volver al historial tal como estaba, con el mismo identificador.

#### Scenario: Restaurar con sus datos

- **WHEN** se restaura una ruta con nombre, notas, etiquetas y actividad corregida
- **THEN** vuelve a la lista, a los totales y al calendario con todos esos datos y las mismas cifras

#### Scenario: Restaurar una no disponible

- **WHEN** una de las rutas no está en la papelera de la cuenta
- **THEN** se responde 409 con el código `ROUTES_UNAVAILABLE` y no se restaura ninguna

#### Scenario: Borrar de nuevo

- **WHEN** una ruta restaurada se envía otra vez a la papelera
- **THEN** su caducidad se cuenta desde el último borrado

### Requirement: Borrado definitivo

La API SHALL permitir eliminar definitivamente una ruta de la papelera o todas a la vez. SHALL borrar sus datos y sus puntos, y el archivo original cuando ninguna otra ruta lo use. SHALL NOT permitirlo con una ruta que no esté en la papelera.

#### Scenario: Eliminar una definitivamente

- **WHEN** se elimina una ruta de la papelera
- **THEN** desaparecen la ruta, sus puntos y su original, y no se puede restaurar

#### Scenario: Original compartido con otra ruta

- **WHEN** se elimina una de las rutas de un GPX con varios tracks y queda otra, en el historial o en la papelera
- **THEN** el original se conserva y se puede descargar desde la otra cuando está en el historial

#### Scenario: Vaciar la papelera

- **WHEN** se vacía la papelera
- **THEN** desaparecen todas sus rutas y no cambia ninguna del historial

#### Scenario: Ruta que no está en la papelera

- **WHEN** se pide eliminar definitivamente una ruta del historial
- **THEN** se recibe 404 con el código `NOT_FOUND` y la ruta no cambia

#### Scenario: Importar tras el borrado definitivo

- **WHEN** se importa el archivo de una ruta eliminada definitivamente
- **THEN** se importa como nueva, sin los datos que tenía

### Requirement: Caducidad

Una ruta SHALL dejar de estar en la papelera a los 30 días exactos de borrarla. El sistema SHALL eliminar definitivamente las caducadas de todas las cuentas, también las desactivadas, al arrancar y al menos una vez cada hora.

#### Scenario: Antes y después del plazo

- **WHEN** han pasado 30 días menos un segundo desde el borrado y, después, 30 días
- **THEN** primero se puede restaurar y después no aparece ni se puede restaurar, aunque no se haya purgado

#### Scenario: Purga

- **WHEN** la aplicación arranca, o lleva una hora en marcha, con rutas caducadas en una cuenta activa y en otra desactivada
- **THEN** se borran con sus puntos y con los originales que nadie más usa, y no cambian las no caducadas

#### Scenario: Importar una caducada sin purgar

- **WHEN** se importa el archivo de una ruta caducada que aún no se ha purgado
- **THEN** se importa como nueva

#### Scenario: Fallo de la purga

- **WHEN** la purga falla
- **THEN** la aplicación sigue atendiendo peticiones, lo registra sin datos de las rutas y lo vuelve a intentar en la siguiente

#### Scenario: Parada durante la purga

- **WHEN** se solicita la parada mientras se purga
- **THEN** la aplicación se detiene sin dejar ninguna ruta a medio borrar

### Requirement: Privacidad de la papelera

La papelera SHALL ser accesible solo para su cuenta.

#### Scenario: Papelera ajena

- **WHEN** una persona, aunque sea administradora, consulta o vacía su papelera, o intenta restaurar o eliminar una ruta de la papelera de otra cuenta
- **THEN** no ve ni cambia ninguna ruta ajena, y la respuesta es la misma que si no existiera

### Requirement: Borrar desde la web

La web SHALL permitir enviar a la papelera una ruta desde su detalle y varias desde la lista. Con una sola SHALL NOT pedir confirmación y SHALL ofrecer «Deshacer»; con varias SHALL pedirla.

#### Scenario: Borrar y deshacer

- **WHEN** se borra una ruta desde su detalle y se pulsa «Deshacer» en el aviso
- **THEN** se pasa al historial, se anuncia el borrado y, al deshacer, la ruta vuelve a la lista

#### Scenario: Borrar varias

- **WHEN** se seleccionan tres rutas y se pulsa «Enviar a la papelera»
- **THEN** se indica cuántas son y durante cuánto tiempo se pueden recuperar, y solo se borran si se confirma

### Requirement: Página de la papelera

La web SHALL ofrecer desde el historial una página con las rutas de la papelera y los días que le quedan a cada una, para restaurar una o varias, eliminar una definitivamente o vaciarla. Las dos últimas SHALL pedir confirmación.

#### Scenario: Restaurar varias

- **WHEN** se seleccionan dos rutas y se pulsa «Restaurar»
- **THEN** desaparecen de la papelera, se anuncia y vuelven al historial

#### Scenario: Confirmar el borrado definitivo

- **WHEN** se pulsa «Eliminar definitivamente» o «Vaciar papelera»
- **THEN** se indica cuántas rutas se borrarán y que no se puede deshacer, y solo ocurre si se confirma

#### Scenario: Aviso del original compartido

- **WHEN** alguna de las rutas que se van a eliminar procede de un GPX
- **THEN** la confirmación explica que el archivo original se conserva, con el recorrido, mientras lo use otra ruta

#### Scenario: Estados de la papelera

- **WHEN** la papelera está vacía o falla su consulta
- **THEN** se explica, o se ve el error con la opción «Reintentar»

#### Scenario: Papelera accesible

- **WHEN** se usa la página solo con el teclado, a 360 píxeles de ancho y con nombres largos
- **THEN** se pueden hacer todas las operaciones con el foco visible y sin desplazamiento horizontal
