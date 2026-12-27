# etiquetas-rutas Specification

## Purpose

Permite a cada persona organizar sus rutas con etiquetas propias, asignarlas a una o a varias rutas y corregirlas en un único lugar.

## Requirements

### Requirement: Etiquetas de la cuenta

Cada cuenta SHALL tener sus propias etiquetas, que se crean al asignarlas por primera vez. Dos nombres SHALL ser la misma etiqueta si solo difieren en mayúsculas o en espacios sobrantes, y etiquetas distintas si difieren en acentos.

#### Scenario: Etiqueta nueva

- **WHEN** se asigna a una ruta una etiqueta que la cuenta no tenía
- **THEN** la etiqueta se crea y aparece entre las de la cuenta

#### Scenario: Mayúsculas y espacios

- **WHEN** existe «Monte» y se asigna « monte »
- **THEN** la ruta queda con «Monte» y no se crea otra

#### Scenario: Acentos

- **WHEN** existe «Aragon» y se asigna «Aragón»
- **THEN** son dos etiquetas distintas

#### Scenario: Misma etiqueta en otra cuenta

- **WHEN** dos cuentas usan una etiqueta con el mismo nombre y una la renombra
- **THEN** la de la otra no cambia

### Requirement: Límites de las etiquetas

Una etiqueta SHALL tener de 1 a 40 caracteres, sin comas ni saltos de línea. Una ruta SHALL admitir 20 etiquetas como máximo.

#### Scenario: Etiqueta no válida

- **WHEN** se envía una etiqueta vacía, con más de 40 caracteres o con una coma
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y no cambia nada

#### Scenario: Demasiadas etiquetas en una ruta

- **WHEN** se guardan 21 etiquetas distintas en una ruta
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y no cambia nada

### Requirement: Etiquetar varias rutas

La API SHALL permitir añadir y quitar etiquetas en un lote de 1 a 100 rutas propias, sin tocar las demás etiquetas de cada una. El lote SHALL aplicarse entero o no aplicarse.

#### Scenario: Añadir y quitar

- **WHEN** se añade «Pirineos» y se quita «Pendiente» en tres rutas con etiquetas distintas
- **THEN** las tres tienen «Pirineos», ninguna tiene «Pendiente» y conservan las demás

#### Scenario: Ruta no disponible en el lote

- **WHEN** una de las rutas no existe, es de otra cuenta o está en la papelera
- **THEN** se responde 409 con el código `ROUTES_UNAVAILABLE`, sin indicar cuál, y no cambia ninguna

#### Scenario: Límite superado en el lote

- **WHEN** alguna ruta pasaría de 20 etiquetas
- **THEN** se responde 409 con el código `TOO_MANY_TAGS`, no cambia ninguna ruta y no se crean etiquetas

#### Scenario: Lote demasiado grande

- **WHEN** se envían 101 rutas
- **THEN** se responde 400 con el código `VALIDATION_ERROR`

### Requirement: Consultar las etiquetas

La API SHALL devolver las etiquetas de la cuenta, ordenadas alfabéticamente, con el número de rutas que usa cada una sin contar las de la papelera.

#### Scenario: Número de rutas

- **WHEN** una etiqueta está en tres rutas y una de ellas está en la papelera
- **THEN** la consulta indica 2 rutas

#### Scenario: Etiqueta sin rutas

- **WHEN** ninguna ruta usa ya una etiqueta
- **THEN** sigue en la consulta, con 0 rutas

### Requirement: Renombrar y unir etiquetas

La API SHALL permitir renombrar una etiqueta en todas sus rutas a la vez. Si el nombre es el de otra etiqueta de la cuenta, SHALL exigir una confirmación expresa para unirlas.

#### Scenario: Renombrar

- **WHEN** se renombra «Pirineo» como «Pirineos»
- **THEN** todas sus rutas, también las de la papelera, muestran «Pirineos»

#### Scenario: Cambiar solo las mayúsculas

- **WHEN** se renombra «monte» como «Monte»
- **THEN** la misma etiqueta pasa a mostrarse como «Monte»

#### Scenario: Nombre ocupado

- **WHEN** se renombra con el nombre de otra etiqueta sin confirmar la unión
- **THEN** se responde 409 con el código `TAG_EXISTS` y no cambia nada

#### Scenario: Unir

- **WHEN** se confirma la unión de «Pirineo» con «Pirineos»
- **THEN** solo queda «Pirineos», en todas las rutas que tenían alguna de las dos y una sola vez en cada una

### Requirement: Eliminar una etiqueta

La API SHALL permitir eliminar una etiqueta, que SHALL desaparecer de todas sus rutas sin borrar ninguna.

#### Scenario: Eliminar una etiqueta en uso

- **WHEN** se elimina una etiqueta que usan varias rutas
- **THEN** las rutas se conservan sin ella, con sus demás etiquetas

### Requirement: Privacidad de las etiquetas

Las etiquetas SHALL ser accesibles solo para su cuenta y SHALL borrarse al eliminarla.

#### Scenario: Etiqueta ajena

- **WHEN** una persona, aunque sea administradora, renombra o elimina una etiqueta de otra cuenta, o la quita en un lote de rutas propias
- **THEN** recibe 404 con el código `NOT_FOUND`, igual que si no existiera, y no cambia nada

#### Scenario: Eliminar la cuenta con etiquetas

- **WHEN** se elimina una cuenta con etiquetas y rutas en la papelera
- **THEN** se borran todas sus etiquetas, rutas y archivos

### Requirement: Elegir etiquetas en la web

Al etiquetar, la web SHALL sugerir las etiquetas de la cuenta y SHALL permitir escribir otras nuevas y quitar las elegidas.

#### Scenario: Sugerencias

- **WHEN** se escribe «pir» y la cuenta tiene «Pirineos»
- **THEN** se ofrece «Pirineos» y se puede elegir con el teclado

#### Scenario: Quitar una elegida

- **WHEN** se quita una etiqueta con el teclado
- **THEN** desaparece, se anuncia y el foco no se pierde

### Requirement: Página de etiquetas

La web SHALL ofrecer desde el historial una página con las etiquetas de la cuenta y su número de rutas, para renombrarlas, unirlas y eliminarlas.

#### Scenario: Unir desde la página

- **WHEN** se renombra una etiqueta con el nombre de otra
- **THEN** se avisa de que se unirán y solo ocurre si se confirma

#### Scenario: Eliminar desde la página

- **WHEN** se pulsa «Eliminar» en una etiqueta
- **THEN** se indica a cuántas rutas afecta y que las rutas no se borran, y se pide confirmación

#### Scenario: Ver sus rutas

- **WHEN** se pulsa el nombre de una etiqueta
- **THEN** se abre el historial filtrado por ella

#### Scenario: Sin etiquetas

- **WHEN** la cuenta no tiene etiquetas
- **THEN** se explica cómo crear la primera

#### Scenario: Fallo al cargar las etiquetas

- **WHEN** falla la consulta
- **THEN** se ve el error con la opción «Reintentar»

#### Scenario: Etiquetas en el móvil

- **WHEN** se usa la página solo con el teclado, a 360 píxeles de ancho y con nombres de 40 caracteres
- **THEN** se pueden hacer todas las operaciones con el foco visible y sin desplazamiento horizontal
