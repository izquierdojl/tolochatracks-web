# accesorios Specification

## Purpose
Permite a cada persona llevar un fichero de los accesorios que usa en sus rutas, como zapatillas, bastones o ropa, y saber cuánto los ha usado y cuánto le cuestan.

## Requirements

### Requirement: Fichas de accesorios

La API SHALL permitir crear, consultar y editar los accesorios de la cuenta. Cada uno SHALL tener modelo, precio en euros y fecha de adquisición, y opcionalmente descripción, tipo y foto. Al editar, SHALL cambiar solo los campos que incluya la petición. Dos accesorios SHALL poder tener el mismo modelo.

#### Scenario: Crear un accesorio

- **WHEN** se crea un accesorio con modelo, precio y fecha de adquisición
- **THEN** aparece entre los de la cuenta con esos datos, sin tipo, sin foto, sin uso por defecto y sin uso

#### Scenario: Falta un dato obligatorio

- **WHEN** se crea sin modelo, sin precio o sin fecha de adquisición, o al editar se vacía uno de ellos
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y el campo afectado, y no cambia nada

#### Scenario: Editar un solo campo del accesorio

- **WHEN** se envía solo el precio de un accesorio con descripción y tipo
- **THEN** cambian el precio y los costes, y lo demás se conserva

#### Scenario: Mismo modelo dos veces

- **WHEN** se crean dos accesorios con el mismo modelo
- **THEN** son dos fichas distintas, cada una con su uso

### Requirement: Límites de los accesorios

El modelo SHALL tener de 1 a 100 caracteres, la descripción 1.000 como máximo y el precio SHALL estar entre 0 y 100.000 euros, con dos decimales como máximo. La fecha de adquisición SHALL NOT ser posterior al día actual en la zona horaria de la cuenta. Una cuenta SHALL admitir 200 accesorios, contando los retirados.

#### Scenario: Datos del accesorio fuera de los límites

- **WHEN** se envía un modelo de 101 caracteres, una descripción de 1.001, un precio negativo o una fecha de mañana
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y el campo afectado

#### Scenario: Accesorio gratuito

- **WHEN** se crea un accesorio con precio 0
- **THEN** se acepta, y sus costes son 0 en cuanto tiene uso

#### Scenario: Demasiados accesorios

- **WHEN** una cuenta con 200 accesorios, algunos retirados, crea otro
- **THEN** se responde 409 con el código `TOO_MANY_ACCESSORIES` y no se crea

### Requirement: Tipos de accesorio

Cada cuenta SHALL tener sus propios tipos, de 1 a 40 caracteres, que se crean al usarlos por primera vez. Un accesorio SHALL tener uno como máximo. Dos nombres SHALL ser el mismo tipo si solo difieren en mayúsculas o en espacios sobrantes.

#### Scenario: Tipo nuevo

- **WHEN** se guarda un accesorio con un tipo que la cuenta no tenía
- **THEN** el tipo se crea y aparece entre los de la cuenta, con 1 accesorio

#### Scenario: Tipo existente con otras mayúsculas

- **WHEN** existe «Zapatillas» y se guarda un accesorio con « zapatillas »
- **THEN** queda con «Zapatillas» y no se crea otro

#### Scenario: Quitar el tipo

- **WHEN** se edita un accesorio dejando el tipo vacío
- **THEN** queda sin tipo, y el tipo sigue disponible

### Requirement: Gestionar los tipos

La API SHALL permitir consultar los tipos con su número de accesorios, renombrarlos, unirlos y eliminarlos. Unir SHALL exigir una confirmación expresa. Eliminar un tipo SHALL dejar sus accesorios sin tipo, sin borrar ninguno.

#### Scenario: Renombrar un tipo

- **WHEN** se renombra «Zapas» como «Zapatillas»
- **THEN** todos sus accesorios, también los retirados, muestran «Zapatillas»

#### Scenario: Nombre de tipo ocupado

- **WHEN** se renombra un tipo con el nombre de otro sin confirmar la unión
- **THEN** se responde 409 con el código `TYPE_EXISTS` y no cambia nada

#### Scenario: Unir tipos con el mismo uso por defecto

- **WHEN** se confirma la unión de «Zapas» con «Zapatillas» y ambos tienen un accesorio por defecto para correr
- **THEN** solo queda «Zapatillas», con los accesorios de los dos, y sigue por defecto para correr solo el que ya era de «Zapatillas»

#### Scenario: Eliminar un tipo

- **WHEN** se elimina un tipo con dos accesorios
- **THEN** ambos quedan sin tipo y conservan sus actividades por defecto y su uso

### Requirement: Uso por defecto

Un accesorio SHALL poder marcarse como usado por defecto en ninguna, una o varias actividades. Entre los accesorios de un mismo tipo, solo uno SHALL serlo en cada actividad. Marcar otro SHALL exigir una confirmación expresa y SHALL quitar al anterior solo las actividades en conflicto. Los accesorios sin tipo SHALL NOT tener ese límite.

#### Scenario: Marcar para dos actividades

- **WHEN** se marca un accesorio por defecto para caminar y senderismo
- **THEN** la ficha lo indica y las rutas que ya existían no cambian

#### Scenario: Conflicto sin confirmar

- **WHEN** se marcan para correr unas zapatillas y ya hay otras del mismo tipo por defecto para correr
- **THEN** se responde 409 con el código `DEFAULT_IN_USE`, que nombra el accesorio y la actividad, y no cambia nada

#### Scenario: Sustituir al anterior

- **WHEN** se confirma la sustitución y las anteriores eran por defecto para correr y caminar
- **THEN** las nuevas lo son para correr, las anteriores solo para caminar, y las rutas ya asociadas no cambian

#### Scenario: Conflicto al cambiar el tipo

- **WHEN** se cambia el tipo de un accesorio por defecto al de otro que lo es para la misma actividad
- **THEN** se exige la misma confirmación

#### Scenario: Accesorios sin tipo por defecto

- **WHEN** dos accesorios sin tipo se marcan por defecto para senderismo
- **THEN** ambos quedan marcados sin pedir confirmación

#### Scenario: Marcados a la vez

- **WHEN** dos peticiones simultáneas sin confirmar marcan para correr dos zapatillas distintas del mismo tipo
- **THEN** solo una se guarda y la otra recibe `DEFAULT_IN_USE`

### Requirement: Retirar y reactivar

La API SHALL permitir retirar un accesorio con una fecha entre la de adquisición y el día actual, cambiar esa fecha y reactivarlo. Retirarlo SHALL quitarle el uso por defecto y SHALL conservar su ficha, sus rutas y sus cifras. Reactivarlo SHALL NOT devolverle el uso por defecto.

#### Scenario: Retirar un accesorio

- **WHEN** se retira un accesorio por defecto con 30 rutas
- **THEN** sigue en la consulta marcado como retirado, con su fecha y las mismas cifras, y ya no es por defecto en ninguna actividad

#### Scenario: Reactivar un accesorio

- **WHEN** se reactiva un accesorio retirado
- **THEN** vuelve a estar en uso con su historial, sin ninguna actividad por defecto

#### Scenario: Fecha de retirada no válida

- **WHEN** se retira con una fecha anterior a la adquisición o posterior a hoy, o se cambia la adquisición a un día posterior a la retirada
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y no cambia nada

#### Scenario: Retirado por defecto

- **WHEN** se intenta marcar por defecto un accesorio retirado
- **THEN** se responde 409 con el código `ACCESSORY_RETIRED` y no cambia nada

### Requirement: Eliminar un accesorio

La API SHALL permitir eliminar definitivamente un accesorio, con su foto y sus asociaciones. SHALL NOT borrar ni cambiar ninguna otra cosa de las rutas.

#### Scenario: Eliminar un accesorio con rutas

- **WHEN** se elimina un accesorio asociado a rutas del historial y de la papelera
- **THEN** desaparece de todas ellas, y las rutas conservan sus demás datos, cifras y accesorios

### Requirement: Cifras de uso

De cada accesorio, la API SHALL indicar las salidas, la distancia y el tiempo activo de sus rutas del historial. Una salida SHALL ser una ruta. SHALL NOT contar las rutas de la papelera.

#### Scenario: Dos rutas el mismo día

- **WHEN** un accesorio está en dos rutas de 5 km del mismo día y en otra de 10 km de otro día
- **THEN** indica 3 salidas, 20 km y la suma de sus tiempos activos

#### Scenario: Uso y papelera

- **WHEN** una de las rutas de un accesorio se envía a la papelera y después se restaura
- **THEN** deja de contar en sus cifras y vuelve a contar al restaurarla

#### Scenario: Corregir la actividad de una ruta con uso

- **WHEN** cambia la distancia de una ruta al reemplazarla o al corregir su actividad, y conserva el accesorio
- **THEN** las cifras del accesorio usan la distancia nueva

### Requirement: Coste de uso

De cada accesorio, la API SHALL indicar el coste por salida y el coste por kilómetro, dividiendo su precio entre sus salidas y entre sus kilómetros. Sin salidas o sin distancia, el coste correspondiente SHALL quedar sin valor.

#### Scenario: Coste por salida y por kilómetro

- **WHEN** un accesorio de 120 € tiene 40 salidas y 480 km
- **THEN** indica 3 € por salida y 0,25 € por kilómetro

#### Scenario: Accesorio sin uso

- **WHEN** un accesorio no tiene rutas
- **THEN** sus cifras de uso son 0 y sus costes no tienen valor

#### Scenario: Rutas sin distancia

- **WHEN** todas las rutas de un accesorio tienen distancia 0
- **THEN** tiene coste por salida y no tiene coste por kilómetro

### Requirement: Cifras con muchas rutas

La consulta de los accesorios SHALL responder en menos de 1 segundo con 10.000 rutas y tres accesorios en cada una.

#### Scenario: Historial grande con accesorios

- **WHEN** se consultan los accesorios de una cuenta de ese tamaño
- **THEN** se reciben todas las cifras correctas dentro de ese tiempo

### Requirement: Foto del accesorio

La API SHALL permitir guardar, sustituir, consultar y quitar una foto por accesorio. SHALL aceptar solo un JPEG completo de hasta 1.024 píxeles por lado y 512 KiB, sin metadatos ni datos añadidos, y SHALL rechazar cualquier otro contenido sin cambiar la foto anterior.

#### Scenario: Guardar y sustituir la foto

- **WHEN** se guarda una foto y después otra
- **THEN** solo se conserva la segunda

#### Scenario: Foto no admitida

- **WHEN** se envía un PNG, un JPEG de 1.025 píxeles de ancho o uno con metadatos EXIF
- **THEN** se responde 400 con el código `INVALID_PHOTO` y un motivo en español, y se conserva la anterior

#### Scenario: Foto demasiado grande

- **WHEN** el archivo supera 512 KiB
- **THEN** se responde 413 con el código `PAYLOAD_TOO_LARGE` y no se guarda nada

#### Scenario: Quitar la foto

- **WHEN** se quita la foto, y se vuelve a pedir que se quite
- **THEN** el accesorio queda sin foto y ambas peticiones terminan correctamente

#### Scenario: Consultar sin foto

- **WHEN** se pide la foto de un accesorio que no tiene
- **THEN** se responde 404 con el código `NOT_FOUND`

### Requirement: Privacidad de los accesorios

Los accesorios, sus tipos y sus fotos SHALL ser accesibles solo para su cuenta y SHALL borrarse al eliminarla. Los registros técnicos SHALL NOT contener modelos, descripciones, tipos ni precios.

#### Scenario: Accesorio ajeno

- **WHEN** una persona, aunque sea administradora, consulta, edita, retira, reactiva o elimina un accesorio de otra cuenta, o consulta, cambia o quita su foto
- **THEN** recibe 404 con el código `NOT_FOUND`, igual que si no existiera, y no cambia nada

#### Scenario: Tipo ajeno

- **WHEN** dos cuentas tienen un tipo con el mismo nombre y una intenta renombrar o eliminar el de la otra
- **THEN** recibe 404 con el código `NOT_FOUND`, y cada consulta solo devuelve los propios

#### Scenario: Eliminar la cuenta con accesorios

- **WHEN** se elimina una cuenta con accesorios, tipos, fotos y rutas asociadas
- **THEN** se borran todos

#### Scenario: Fallo al guardar un accesorio

- **WHEN** la base de datos falla al crear, editar o asociar un accesorio
- **THEN** no cambia nada, y los registros técnicos no contienen sus datos

### Requirement: Página de accesorios

La web SHALL mostrar los accesorios con su foto, modelo, tipo, actividades por defecto, fecha de adquisición y sus cinco cifras: salidas, kilómetros, tiempo activo, coste por salida y coste por kilómetro. Los retirados SHALL verse aparte, identificados con texto y con las mismas cifras.

#### Scenario: Ver los accesorios

- **WHEN** se abre la página con accesorios en uso y retirados
- **THEN** se ven primero los que están en uso y después, en «Retirados», los demás, cada uno con sus cifras y un enlace a su ficha

#### Scenario: Costes sin valor

- **WHEN** un accesorio no tiene rutas
- **THEN** sus costes se muestran como «—»

#### Scenario: Estados de la página de accesorios

- **WHEN** la página está cargando, no hay accesorios o falla la consulta
- **THEN** cada caso se explica: sin accesorios se ofrece crear el primero y, si falla, «Reintentar»

#### Scenario: Accesorios accesibles

- **WHEN** se usan la lista, la ficha, el formulario y los tipos solo con el teclado, a 360 píxeles de ancho y con modelos de 100 caracteres
- **THEN** se pueden hacer todas las operaciones con el foco visible y sin desplazamiento horizontal

### Requirement: Ficha en la web

La web SHALL permitir crear, consultar y editar un accesorio, marcar sus actividades por defecto, retirarlo, reactivarlo y eliminarlo. Un retirado SHALL poder consultarse como los demás. Eliminar SHALL pedir confirmación.

#### Scenario: Precio con coma

- **WHEN** se escribe «129,95» o «129.95» como precio
- **THEN** se guarda y se muestra como 129,95 €

#### Scenario: Error en el formulario del accesorio

- **WHEN** la API rechaza un campo o falla la petición
- **THEN** se ve el motivo junto al campo o en el formulario, y se conserva lo escrito

#### Scenario: Confirmar la sustitución

- **WHEN** se guardan unas zapatillas por defecto para correr y ya hay otras
- **THEN** se indica cuáles dejarán de serlo y solo ocurre si se confirma

#### Scenario: Retirar desde la ficha

- **WHEN** se pulsa «Retirar» y se acepta la fecha propuesta, que es hoy
- **THEN** la ficha indica que está retirado y desde cuándo, y ofrece «Reactivar»

#### Scenario: Eliminar desde la ficha

- **WHEN** se pulsa «Eliminar»
- **THEN** se indica a cuántas rutas afecta, contando las de la papelera, que no se borran y que no se puede deshacer, se recuerda que se puede retirar, y solo ocurre si se confirma

#### Scenario: Ficha inexistente

- **WHEN** se abre la dirección de un accesorio ajeno o inexistente
- **THEN** se ve el mismo aviso de que no existe, con un enlace a los accesorios

### Requirement: Elegir la foto en la web

La web SHALL permitir subir una foto o pegarla del portapapeles, y SHALL prepararla en el navegador antes de enviarla: entera, reducida a los límites y sin datos ocultos.

#### Scenario: Subir una foto grande

- **WHEN** se elige una foto apaisada de varios megas con las coordenadas donde se hizo
- **THEN** se guarda entera, con sus proporciones y dentro de los límites, y lo enviado no contiene las coordenadas

#### Scenario: Pegar una imagen

- **WHEN** se copia una imagen de otra página y se pega en la ficha
- **THEN** se guarda como foto del accesorio

#### Scenario: Pegar algo que no es una imagen

- **WHEN** se pega en la zona de la foto la dirección de una imagen
- **THEN** no se descarga ni se envía nada, y se explica que hay que copiar la imagen

#### Scenario: Foto ilegible

- **WHEN** se elige un archivo que el navegador no puede leer como imagen o que supera 25 MB
- **THEN** no se envía nada, se explica el motivo y se conserva la foto anterior

#### Scenario: Fallo de la foto al crear

- **WHEN** se crea un accesorio con foto y falla solo el envío de la foto
- **THEN** el accesorio queda creado, se ve el motivo y se puede volver a intentar

### Requirement: Buscar una foto

Junto a la foto, la web SHALL ofrecer un enlace que abre en otra pestaña una búsqueda de imágenes con el modelo escrito, y SHALL indicar qué buscador lo recibirá. SHALL NOT pedir nada a otros dominios mientras no se pulse.

#### Scenario: Enlace de búsqueda

- **WHEN** se ha escrito un modelo y se pulsa «Buscar imágenes»
- **THEN** se abre otra pestaña con la búsqueda de ese modelo, y la ficha sigue abierta con lo escrito

#### Scenario: Sin modelo

- **WHEN** el modelo está vacío
- **THEN** no se ofrece el enlace

#### Scenario: Accesorios sin terceros

- **WHEN** se recorren la lista, una ficha y el formulario sin pulsar el enlace
- **THEN** el navegador no pide nada a otros dominios

### Requirement: Tipos en la web

Al escribir el tipo, la web SHALL sugerir los de la cuenta. Desde los accesorios SHALL enlazar una página con los tipos y su número de accesorios, para renombrarlos, unirlos y eliminarlos.

#### Scenario: Sugerir un tipo

- **WHEN** se escribe «zap» y la cuenta tiene «Zapatillas»
- **THEN** se ofrece «Zapatillas» y se puede elegir con el teclado

#### Scenario: Unir tipos desde la página

- **WHEN** se renombra un tipo con el nombre de otro
- **THEN** se avisa de que se unirán y de que, si coinciden en una actividad por defecto, se conserva la del tipo que queda, y solo ocurre si se confirma

#### Scenario: Eliminar un tipo desde la página

- **WHEN** se pulsa «Eliminar» en un tipo
- **THEN** se indica a cuántos accesorios afecta y que no se borran, y se pide confirmación

#### Scenario: Página sin tipos

- **WHEN** la cuenta no tiene tipos o falla la consulta
- **THEN** se explica cómo crear el primero, o se ve el error con «Reintentar»
