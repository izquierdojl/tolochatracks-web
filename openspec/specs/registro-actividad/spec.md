# registro-actividad Specification

## Purpose

Permite a cada persona saber qué ha pasado con sus rutas y con su cuenta, desde la web, desde la app o por acción del sistema, sin que nadie más lo vea. No es el registro técnico del servidor.

## Requirements

### Requirement: Entradas del registro

El sistema SHALL anotar en el registro de la cuenta afectada cada operación de importación, rutas, etiquetas, accesorios, acceso, cuenta y descarga descrita en esta especificación, con su instante, su tipo, lo ocurrido, su origen y si fue un error. Una operación sobre varias rutas SHALL ser una sola entrada con el detalle de cada una.

#### Scenario: Operación en lote

- **WHEN** se envían 40 rutas a la papelera en una petición
- **THEN** hay una sola entrada, que indica 40 rutas y permite consultar cuáles

#### Scenario: Registro inicial

- **WHEN** se actualiza una instalación que ya tenía rutas
- **THEN** el registro de cada cuenta está vacío

### Requirement: Origen de una entrada

Cada entrada SHALL indicar si procede de la web, de la app, de otro programa, de un administrador o del propio sistema. En los tres primeros casos SHALL deducirse del programa que declara la petición.

#### Scenario: Importar desde la app y desde la web

- **WHEN** se importa una ruta con el programa declarado `TolochaTracks` y otra desde un navegador
- **THEN** la primera entrada tiene el origen «app» y la segunda, «web»

#### Scenario: Otro programa

- **WHEN** la petición no declara programa o declara uno desconocido
- **THEN** la operación funciona igual y su entrada tiene el origen «otro»

### Requirement: Registro de las importaciones

El sistema SHALL crear una entrada por cada archivo recibido para importar, reemplazar o restaurar, con el formato y el resultado de cada ruta: importada, reemplazada, repetida, en la papelera, restaurada o rechazada, su motivo y sus avisos. SHALL ser un error si se rechaza alguna ruta.

#### Scenario: Archivo con varios resultados

- **WHEN** se importa un GPX con una ruta nueva, una repetida y una sin fechas
- **THEN** hay una entrada marcada como error, con los tres resultados en el orden del archivo y el motivo del rechazo

#### Scenario: Ruta repetida

- **WHEN** la app reenvía una ruta que el servidor ya tiene
- **THEN** hay otra entrada con el resultado repetida, que no es un error

#### Scenario: Cambios al reemplazar

- **WHEN** se reemplaza una ruta de «correr» con un archivo que indica «caminar»
- **THEN** la entrada indica el reemplazo y el cambio de actividad, con el valor anterior y el nuevo

### Requirement: Importaciones fallidas

El sistema SHALL anotar como error, con su motivo, la importación de una cuenta con sesión que falle entera, y SHALL NOT cambiar por ello la respuesta que recibe el cliente.

#### Scenario: Archivo dañado o demasiado grande

- **WHEN** se envían un archivo cortado y otro de más de 25 MB
- **THEN** las respuestas son 422 y 413, como hasta ahora, y hay una entrada de error por cada uno con su motivo

#### Scenario: Reemplazo que no corresponde

- **WHEN** se pide reemplazar una ruta con el archivo de otra, o una ruta de otra cuenta
- **THEN** la entrada indica que falló el reemplazo y su motivo, sin ningún dato de la ruta ajena

#### Scenario: Importación sin sesión

- **WHEN** se envía un archivo sin una sesión válida
- **THEN** no se crea ninguna entrada

### Requirement: Nombre del archivo importado

La web SHALL enviar el nombre de cada archivo que importa y la entrada SHALL mostrarlo. La API SHALL admitir que falte o no sea válido, SHALL limitarlo a 255 caracteres y SHALL NOT recibirlo en la dirección de la petición.

#### Scenario: Nombre con acentos

- **WHEN** se importa desde la web el archivo «Peñarroya ⛰️.gpx»
- **THEN** la entrada muestra ese nombre exacto

#### Scenario: Sin nombre o con uno no válido

- **WHEN** se importa un archivo sin indicar su nombre o con un valor que no se puede interpretar
- **THEN** la ruta se importa y la entrada queda sin nombre de archivo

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

### Requirement: Registro de las etiquetas

El sistema SHALL anotar las etiquetas añadidas y quitadas en un lote, con las rutas que hayan cambiado, y el cambio de nombre, la unión y la eliminación de una etiqueta, con los nombres implicados y el número de rutas afectadas.

#### Scenario: Etiquetar varias rutas

- **WHEN** se añade «Pirineos» a tres rutas y una ya la tenía
- **THEN** hay una entrada con «Pirineos» y las dos rutas que han cambiado

#### Scenario: Renombrar, unir y eliminar

- **WHEN** se renombra una etiqueta, se une con otra y se elimina la resultante
- **THEN** hay tres entradas con los nombres anteriores y nuevos, que se siguen viendo después de eliminarla

### Requirement: Purga automática en el registro

El sistema SHALL anotar, con el origen «sistema», las rutas que elimina al caducar en la papelera. Las de una cuenta eliminadas en una misma pasada SHALL compartir entrada.

#### Scenario: Purga de varias rutas

- **WHEN** la tarea periódica elimina tres rutas caducadas de una cuenta y una de otra
- **THEN** la primera cuenta tiene una entrada con tres rutas y la segunda, una con la suya

#### Scenario: Purga al importar

- **WHEN** una importación elimina antes una ruta caducada de la cuenta
- **THEN** la eliminación tiene su propia entrada, con el origen «sistema»

### Requirement: Registro de los accesos

El sistema SHALL anotar cada inicio de sesión, cada acceso rechazado a una cuenta existente, cada cierre de sesión y cada cambio de contraseña, con el origen, la dirección IP y el navegador declarado. SHALL NOT guardar contraseñas ni identificadores de sesión.

#### Scenario: Acceso correcto y cierre

- **WHEN** una persona entra y después cierra la sesión
- **THEN** hay dos entradas con su IP y su navegador

#### Scenario: Contraseña errónea

- **WHEN** alguien falla la contraseña de una cuenta y su dueña entra después
- **THEN** la dueña ve el intento marcado como error, con la IP y el navegador de quien lo hizo

#### Scenario: Espera por demasiados fallos

- **WHEN** se falla 5 veces con el mismo correo e IP y se intenta 10 veces más durante la espera
- **THEN** hay 5 entradas, y la última indica que empieza la espera

#### Scenario: Cuenta desactivada o temporal caducada

- **WHEN** se intenta entrar con la contraseña correcta de una cuenta desactivada o con una temporal caducada
- **THEN** la entrada indica ese motivo

#### Scenario: Cambiar la contraseña

- **WHEN** una persona cambia su contraseña
- **THEN** hay una entrada que lo indica, sin ninguna de las dos contraseñas

#### Scenario: Proxy no declarado en el registro

- **WHEN** quien conecta no es un proxy de confianza y envía cabeceras con otra dirección
- **THEN** la entrada guarda la dirección real de la conexión

### Requirement: Accesos sin revelar cuentas

Anotar un acceso SHALL NOT permitir averiguar si una cuenta existe: la respuesta y el momento en que se envía SHALL NOT depender de ello.

#### Scenario: Correo sin cuenta

- **WHEN** se intenta entrar con un correo que no es de ninguna cuenta
- **THEN** la respuesta es la misma que con una contraseña errónea y no se crea ninguna entrada

#### Scenario: Registro lento

- **WHEN** guardar la entrada de un acceso fallido tarda varios segundos
- **THEN** la respuesta no espera a que se guarde

### Requirement: Registro de la cuenta

El sistema SHALL anotar los cambios de nombre, zona horaria y vista por defecto, con su valor anterior y nuevo, y que se ha cambiado o quitado el avatar, sin la imagen.

#### Scenario: Cambiar las preferencias

- **WHEN** se cambian el nombre y la zona horaria en una petición
- **THEN** hay una entrada con el antes y el después de ambos

#### Scenario: Cambiar y quitar el avatar

- **WHEN** se guarda un avatar, se quita y se vuelve a quitar
- **THEN** hay dos entradas

### Requirement: Acciones de un administrador

El sistema SHALL anotar en la cuenta afectada el cambio de correo o de rol, la desactivación, la reactivación y la contraseña temporal que haga un administrador o el comando de recuperación. SHALL NOT revelar qué administrador fue, su IP ni su navegador.

#### Scenario: Contraseña temporal

- **WHEN** un administrador genera una contraseña temporal para una cuenta
- **THEN** su dueña ve que lo hizo «un administrador», sin su identidad, su IP ni la contraseña

#### Scenario: Correo, rol y estado

- **WHEN** un administrador cambia el correo y el rol de una cuenta, la desactiva y la reactiva
- **THEN** su dueña ve cada cambio, con el correo y el rol anteriores y nuevos

#### Scenario: Correo propio del administrador

- **WHEN** un administrador cambia su propio correo
- **THEN** su entrada indica el origen de su petición, como un cambio suyo

#### Scenario: Recuperación desde el servidor en el registro

- **WHEN** se ejecuta el comando de recuperación para un administrador
- **THEN** su registro lo indica con el origen «sistema»

### Requirement: Registro de las descargas

El sistema SHALL anotar cada descarga completa de una ruta en GPX, en JSON o de su archivo original.

#### Scenario: Descargar los tres formatos

- **WHEN** se descarga una ruta en GPX, en JSON y su original
- **THEN** hay tres entradas con la ruta y el formato de cada una

#### Scenario: Descarga rechazada

- **WHEN** se intenta descargar una ruta que no existe o es de otra cuenta
- **THEN** no se crea ninguna entrada en ninguna de las dos cuentas

### Requirement: Rutas eliminadas definitivamente en el registro

Al eliminar definitivamente una ruta, también por caducidad, sus entradas SHALL conservar de ella solo la fecha y la actividad, además de lo que ocurrió. SHALL desaparecer su nombre, los valores anteriores y nuevos y el nombre del archivo con que se importó.

#### Scenario: Entradas anteriores

- **WHEN** se importa desde un archivo, se renombra, se etiqueta y se elimina definitivamente una ruta
- **THEN** ninguna entrada contiene su nombre, sus etiquetas ni el del archivo, y todas muestran su fecha y su actividad

#### Scenario: Entrada con más rutas

- **WHEN** se elimina definitivamente una de las tres rutas de una entrada
- **THEN** las otras dos conservan sus datos en ella

#### Scenario: Ruta en la papelera en el registro

- **WHEN** una ruta está en la papelera y se puede restaurar
- **THEN** sus entradas conservan todos sus datos

### Requirement: Integridad del registro

Todo cambio en rutas, etiquetas o datos de la cuenta y su entrada SHALL guardarse juntos o no guardarse. Si falla la entrada de un acceso, un cierre de sesión, una descarga o una importación fallida, la operación SHALL terminar igual.

#### Scenario: Fallo al anotar un cambio

- **WHEN** no se puede guardar la entrada de una edición, una importación o un cambio de contraseña
- **THEN** se responde con un error y no cambia nada

#### Scenario: Fallo al anotar un acceso

- **WHEN** no se puede guardar la entrada de un inicio de sesión o de una descarga
- **THEN** la persona entra o recibe el archivo, y el servidor lo indica en sus registros técnicos

#### Scenario: Parada con entradas pendientes

- **WHEN** se solicita la parada mientras se guarda la entrada de un acceso
- **THEN** la aplicación termina de guardarla antes de cerrar la base de datos

### Requirement: Consultar el registro

La API SHALL devolver las entradas de la cuenta de la más reciente a la más antigua, por páginas de 25, y las rutas de una entrada, por páginas de 100. SHALL permitir combinar filtros por tipo, origen, fechas en la zona horaria de la cuenta y solo errores.

#### Scenario: Páginas del registro

- **WHEN** hay 30 entradas del mismo instante y se piden todas las páginas
- **THEN** se reciben 25 y 5, sin repetir ni omitir ninguna

#### Scenario: Combinar filtros

- **WHEN** se piden las importaciones de la app con errores de un día
- **THEN** solo se reciben las que cumplen todo, con ese día en la zona horaria de la cuenta

#### Scenario: Filtro no válido

- **WHEN** se pide un tipo desconocido o una fecha final anterior a la inicial
- **THEN** se responde 400 con el código `VALIDATION_ERROR`

#### Scenario: Entrada con muchas rutas

- **WHEN** se consulta una entrada con 150 rutas
- **THEN** sus rutas se reciben en dos páginas de 100 y 50, en su orden

### Requirement: Conservación del registro

Una entrada SHALL dejar de verse a los 365 días exactos. El sistema SHALL borrar las caducadas de todas las cuentas, también las desactivadas, al arrancar y al menos una vez cada hora. SHALL borrar todas las de una cuenta al eliminarla.

#### Scenario: Antes y después del año

- **WHEN** han pasado 365 días menos un segundo desde una entrada y, después, 365 días
- **THEN** primero se ve y después no, aunque no se haya borrado todavía

#### Scenario: Borrado de las caducadas

- **WHEN** la tarea periódica se ejecuta con entradas caducadas y vigentes en varias cuentas
- **THEN** borra solo las caducadas

#### Scenario: Fallo al borrar las caducadas

- **WHEN** falla el borrado de las entradas o el de la papelera
- **THEN** el otro se hace igual, la aplicación sigue atendiendo y se reintenta en la siguiente pasada

#### Scenario: Eliminar la cuenta con registro

- **WHEN** se elimina una cuenta
- **THEN** se borran todas sus entradas

### Requirement: Vaciar el registro

La API SHALL permitir a cada persona borrar todas las entradas de su registro a la vez. Después SHALL quedar una sola entrada que indique que se vació, con su origen, su IP y su navegador.

#### Scenario: Vaciar

- **WHEN** se vacía un registro con entradas de todos los tipos
- **THEN** solo queda la entrada del vaciado, y las rutas y la cuenta no cambian

#### Scenario: Vaciar dos veces

- **WHEN** se vacía de nuevo
- **THEN** solo queda la entrada del último vaciado

### Requirement: Privacidad del registro

El registro SHALL ser accesible solo para su cuenta. Los registros técnicos del servidor SHALL NOT contener sus nombres, archivos, etiquetas, correos, direcciones IP ni navegadores.

#### Scenario: Registro ajeno

- **WHEN** una persona, aunque sea administradora, consulta o vacía su registro, o pide las rutas de una entrada de otra cuenta
- **THEN** no ve ni borra nada ajeno, y la entrada ajena responde 404 con el código `NOT_FOUND`, igual que una inexistente

#### Scenario: Registros técnicos

- **WHEN** falla la base de datos al anotar una edición, un acceso y una importación
- **THEN** los registros técnicos no contienen los datos de esas entradas

### Requirement: Página del registro

La web SHALL mostrar las entradas con su fecha en la zona horaria de la cuenta y una frase en español, enlazar las rutas que sigan en el historial y permitir desplegar el detalle. Los filtros SHALL conservarse en la dirección.

#### Scenario: Ver una importación de la app

- **WHEN** la app ha enviado una ruta y se abre el registro
- **THEN** se ven la fecha, el origen «App», el resultado y un enlace a la ruta

#### Scenario: Desplegar un lote

- **WHEN** se despliega una entrada con varias rutas
- **THEN** se ve cada una con su resultado, y se pueden cargar las siguientes si hay más

#### Scenario: Ruta sin enlace

- **WHEN** la ruta de una entrada está en la papelera o se ha eliminado
- **THEN** no se enlaza con el detalle

#### Scenario: Filtrar y recargar

- **WHEN** se eligen un tipo y «Solo errores» y se recarga la página
- **THEN** se conservan los filtros y sus resultados

#### Scenario: Vaciar desde la página

- **WHEN** se pulsa «Vaciar registro»
- **THEN** se avisa de que se borra todo, también lo que ocultan los filtros, y de que no se puede deshacer, y solo ocurre si se confirma

#### Scenario: Estados del registro

- **WHEN** el registro está cargando, está vacío, no hay resultados con los filtros o falla la consulta
- **THEN** cada caso se explica y, si falla, se ofrece «Reintentar»

#### Scenario: Registro accesible

- **WHEN** se usa la página solo con el teclado, a 360 píxeles de ancho y con nombres largos
- **THEN** se puede filtrar, desplegar y vaciar con el foco visible y sin desplazamiento horizontal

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
