# aplicacion-web Specification

## Purpose
Define la estructura visual de TolochaTracks en el navegador: identidad, tema, adaptación a pantallas, accesibilidad y estados generales.

## Requirements

### Requirement: Identidad de Tolocha

La web SHALL presentarse en español con el nombre TolochaTracks, un emblema propio y una paleta inspirada en los pinos y montes de la sierra de Tolocha.

#### Scenario: Página de inicio

- **WHEN** una persona abre la web sin sesión
- **THEN** ve el nombre, el emblema, la ilustración de la sierra y una breve presentación en español

#### Scenario: Sin recursos de terceros

- **WHEN** se carga la página de inicio
- **THEN** el navegador no pide fuentes, imágenes ni programas a otros dominios

### Requirement: Tema claro y oscuro

La web SHALL ofrecer los temas claro, oscuro y del sistema, y SHALL recordar la elección en ese navegador.

#### Scenario: Primera visita

- **WHEN** una persona entra sin haber elegido tema
- **THEN** la web usa el tema de su sistema

#### Scenario: Cambiar de tema

- **WHEN** elige otro tema
- **THEN** la web cambia sin recargar y conserva la elección en la siguiente visita

#### Scenario: Almacenamiento no disponible

- **WHEN** el navegador impide guardar la preferencia
- **THEN** la web aplica el tema elegido durante la visita sin mostrar un error

### Requirement: Adaptación a la pantalla

La web SHALL ser utilizable desde 360 píxeles de ancho sin desplazamiento horizontal de la página.

#### Scenario: Pantalla de móvil

- **WHEN** la web se abre con 360 píxeles de ancho
- **THEN** la navegación y el contenido son accesibles sin desplazamiento horizontal

#### Scenario: Pantalla de escritorio

- **WHEN** la web se abre con 1280 píxeles de ancho
- **THEN** el contenido aprovecha el ancho sin perder la navegación

### Requirement: Accesibilidad básica

La web SHALL poder manejarse con teclado, SHALL mostrar el foco y SHALL mantener un contraste mínimo de 4,5:1 en el texto normal de ambos temas.

#### Scenario: Uso con teclado

- **WHEN** una persona recorre la página con el tabulador
- **THEN** alcanza todos los controles con el foco visible y puede saltar al contenido principal

#### Scenario: Contraste

- **WHEN** se miden los colores de texto y fondo de cada tema
- **THEN** todas las combinaciones de texto normal alcanzan 4,5:1

### Requirement: Navegación por direcciones

La web SHALL permitir abrir y recargar cualquiera de sus direcciones, y SHALL mostrar una página propia cuando la dirección no exista.

#### Scenario: Recargar una página

- **WHEN** una persona recarga una dirección interna de la web
- **THEN** vuelve a ver la misma página

#### Scenario: Página inexistente

- **WHEN** abre una dirección desconocida
- **THEN** ve un aviso en español con un enlace al inicio

### Requirement: Servicio no disponible

La web SHALL avisar cuando no pueda comunicarse con la API o cuando el servicio esté degradado, y SHALL permitir reintentar.

#### Scenario: API sin respuesta

- **WHEN** la API no responde
- **THEN** la web muestra un aviso en español con la opción «Reintentar» y mantiene su estructura visible

#### Scenario: Recuperación

- **WHEN** la API vuelve a responder y la persona pulsa «Reintentar»
- **THEN** el aviso desaparece sin recargar la página

### Requirement: Páginas privadas

La web SHALL mostrar sin sesión solo la portada, «Acerca de», la pantalla de acceso y el aviso de página inexistente. Para las demás SHALL pedir entrar y volver después a la dirección solicitada, siempre dentro de la propia web. Sin una dirección solicitada, tras entrar SHALL ir al inicio, que con sesión es el panel de estadísticas.

#### Scenario: Dirección privada sin sesión

- **WHEN** se abre una dirección privada sin sesión y se entra
- **THEN** se ve la página pedida

#### Scenario: Entrar sin destino

- **WHEN** se entra desde la portada
- **THEN** se va al panel

#### Scenario: Destino externo

- **WHEN** la dirección de vuelta apunta a otro sitio
- **THEN** tras entrar se va al panel

#### Scenario: Sesión ya iniciada

- **WHEN** se abre la pantalla de acceso con la sesión iniciada
- **THEN** se va al panel

### Requirement: Sesión caducada

La web SHALL avisar cuando la sesión deje de ser válida, SHALL llevar a la pantalla de acceso y SHALL NOT dejar visibles datos de la cuenta anterior.

#### Scenario: Caduca durante el uso

- **WHEN** la sesión deja de ser válida y la persona hace una acción
- **THEN** ve la pantalla de acceso con el aviso «Tu sesión ha caducado» y, al entrar, vuelve a la página

#### Scenario: Cambio de cuenta

- **WHEN** una persona cierra sesión y entra otra en el mismo navegador
- **THEN** la segunda no ve en ningún momento datos de la primera

### Requirement: Navegación según la cuenta

La web SHALL mostrar «Entrar» sin sesión y, con ella, el nombre de la persona, «Mi cuenta» y «Cerrar sesión». El enlace a la gestión de cuentas SHALL mostrarse solo a administradores.

#### Scenario: Persona sin permisos

- **WHEN** entra una persona que no es administradora y abre la dirección de gestión
- **THEN** no ve el enlace en la navegación y la página le indica que no tiene permiso

#### Scenario: Administrador

- **WHEN** entra un administrador
- **THEN** ve el enlace y accede a la gestión de cuentas

#### Scenario: Navegación en el móvil

- **WHEN** un administrador usa la web con 360 píxeles de ancho
- **THEN** alcanza todos los enlaces y acciones sin desplazamiento horizontal

### Requirement: Pantalla de acceso

La web SHALL ofrecer un formulario de acceso compatible con los gestores de contraseñas, con «Mantener la sesión iniciada» desmarcada, y SHALL explicar en español cada rechazo sin borrar el correo escrito.

#### Scenario: Acceso rechazado

- **WHEN** los datos son incorrectos o hay que esperar
- **THEN** se anuncia el motivo, con los minutos de espera si los hay, y el correo sigue escrito

#### Scenario: Contraseña temporal

- **WHEN** se entra con una contraseña temporal
- **THEN** la única página privada disponible es la de elegir una nueva, y al guardarla se continúa a la página pedida

#### Scenario: Conexión sin cifrar

- **WHEN** la API rechaza el acceso por no usar HTTPS
- **THEN** la pantalla explica el motivo y remite a la guía de instalación

### Requirement: Gestión de cuentas en la web

La web SHALL permitir al administrador todas las operaciones de gestión de cuentas. La contraseña temporal SHALL mostrarse una vez, con opción de copiarla, y la eliminación SHALL exigir escribir el correo.

#### Scenario: Crear una cuenta

- **WHEN** el administrador crea una cuenta
- **THEN** ve su contraseña temporal con el aviso de que no volverá a mostrarse, y al cerrar el aviso ya no aparece

#### Scenario: Eliminar una cuenta

- **WHEN** abre la eliminación
- **THEN** el botón no se activa hasta que escribe el correo de la cuenta, y se avisa de que es definitivo

#### Scenario: Cuenta propia en el listado

- **WHEN** ve su propia cuenta en el listado
- **THEN** no se le ofrecen las acciones que no puede aplicarse a sí mismo

#### Scenario: Estados de la página

- **WHEN** el listado está cargando o falla
- **THEN** la web lo indica y, si falla, ofrece reintentar

### Requirement: Página de la cuenta propia

La web SHALL permitir a cada persona cambiar su nombre, su zona horaria y su contraseña, y SHALL mostrar su correo sin poder editarlo.

#### Scenario: Guardar los datos

- **WHEN** cambia el nombre y la zona horaria y guarda
- **THEN** se confirma el cambio y la navegación muestra el nombre nuevo sin recargar

#### Scenario: Uso con teclado de los formularios

- **WHEN** se usa solo el teclado en el acceso, la cuenta y la gestión
- **THEN** se completan todas las operaciones con el foco visible, y los errores quedan asociados a su campo

### Requirement: Página de importación

La web SHALL ofrecer a quien tenga la sesión iniciada una página para elegir y subir hasta 100 archivos JSON o GPX de hasta 25 MB, con un enlace en la navegación.

#### Scenario: Subir varios archivos

- **WHEN** una persona elige varios archivos
- **THEN** se suben uno a uno, se ve cuántos van y cada archivo muestra su resultado en cuanto termina

#### Scenario: Demasiados archivos

- **WHEN** elige más de 100 archivos
- **THEN** no se sube ninguno y se le indica el máximo

#### Scenario: Archivo demasiado grande

- **WHEN** uno de los archivos elegidos supera 25 MB
- **THEN** ese archivo se muestra como rechazado sin subirlo y los demás continúan

#### Scenario: Sin archivos todavía

- **WHEN** abre la página
- **THEN** se explica qué archivos se admiten y sus límites

#### Scenario: Enlace en la navegación

- **WHEN** se compara la navegación con y sin sesión
- **THEN** «Importar» aparece solo con la sesión iniciada

### Requirement: Resultado de la importación

La web SHALL mostrar para cada ruta si se ha importado, reemplazado, omitido por repetida, encontrado en la papelera, restaurado o rechazado, con el motivo y los avisos. De las importadas, reemplazadas y restauradas SHALL mostrar fecha, actividad, distancia y tiempo activo.

#### Scenario: Ruta importada

- **WHEN** termina la subida de un archivo válido
- **THEN** se ven la fecha en la zona horaria de la cuenta, la actividad, la distancia y el tiempo activo, con el mismo formato que la app

#### Scenario: Ruta rechazada

- **WHEN** un archivo o una ruta se rechaza
- **THEN** se ve el motivo en español junto al nombre del archivo

#### Scenario: Reemplazo automático

- **WHEN** un JSON reemplaza a la ruta importada desde GPX
- **THEN** el resultado lo indica

#### Scenario: Resumen final

- **WHEN** terminan todos los archivos
- **THEN** se anuncia cuántas rutas se han importado, reemplazado, omitido y rechazado y, si las hay, cuántas están en la papelera y cuántas se han restaurado

#### Scenario: Ruta en la papelera

- **WHEN** la ruta de un archivo está en la papelera
- **THEN** el resultado lo indica, ofrece «Restaurar» y no enlaza con el detalle

### Requirement: Reemplazar desde la web

La web SHALL permitir reemplazar cada ruta repetida que lo admita, sin volver a elegir el archivo mientras siga abierta la página.

#### Scenario: Reemplazar una repetida

- **WHEN** la persona pulsa «Reemplazar» en una ruta repetida
- **THEN** su resultado pasa a reemplazada y muestra las cifras nuevas, sin cambiar los demás

#### Scenario: No reemplazable

- **WHEN** un GPX coincide con una ruta importada desde JSON
- **THEN** se explica que ya está en su mejor versión y no se ofrece reemplazar

### Requirement: Interrupciones de la subida

La web SHALL seguir con los demás archivos si uno falla por la conexión, SHALL permitir reintentarlo y SHALL avisar antes de cerrar la página con archivos pendientes.

#### Scenario: Fallo de conexión

- **WHEN** falla la conexión al subir un archivo
- **THEN** ese archivo muestra el error y «Reintentar», y los siguientes continúan

#### Scenario: Reintento tras guardar

- **WHEN** la conexión falló después de que el servidor guardara la ruta y se reintenta
- **THEN** el resultado es repetida y no hay duplicados

#### Scenario: Sesión caducada durante la subida

- **WHEN** la sesión deja de ser válida a mitad de la subida
- **THEN** no se envían más archivos y se pide entrar de nuevo

#### Scenario: Cerrar durante la subida

- **WHEN** se intenta cerrar o recargar la página con archivos pendientes
- **THEN** el navegador pide confirmación

#### Scenario: Límite del proxy

- **WHEN** un proxy rechaza el archivo por su tamaño antes de llegar a la aplicación
- **THEN** la web indica que el servidor no admite archivos tan grandes

### Requirement: Importación accesible

La página de importación SHALL poder usarse con teclado, desde 360 píxeles de ancho y con lector de pantalla.

#### Scenario: Importar con teclado

- **WHEN** se usa solo el teclado
- **THEN** se pueden elegir archivos, reemplazar y reintentar con el foco siempre visible

#### Scenario: Importar en el móvil

- **WHEN** se muestran resultados con nombres de archivo largos a 360 píxeles de ancho
- **THEN** no hay desplazamiento horizontal de la página

### Requirement: Acceso al historial y al detalle

La web SHALL mostrar en la navegación el enlace «Rutas» a quien tenga la sesión iniciada, y SHALL enlazar con su detalle cada ruta importada, reemplazada, restaurada o repetida en el resultado de una importación. Desde el historial SHALL enlazar con las páginas de etiquetas y de la papelera.

#### Scenario: Enlace «Rutas»

- **WHEN** se compara la navegación con y sin sesión
- **THEN** «Rutas» aparece solo con la sesión iniciada

#### Scenario: De la importación al detalle

- **WHEN** termina la importación de una ruta nueva o repetida
- **THEN** su resultado incluye un enlace que abre el detalle

#### Scenario: Del historial a etiquetas y papelera

- **WHEN** se abre el historial, también sin rutas
- **THEN** hay enlaces a «Etiquetas» y «Papelera», y ambas páginas enlazan con el historial

### Requirement: Peticiones a terceros

La web SHALL NOT pedir nada a otros dominios, salvo las imágenes de fondo del mapa elegido en el detalle de una ruta.

#### Scenario: Solo el mapa elegido

- **WHEN** se recorren el historial, el calendario y el detalle con OpenStreetMap elegido
- **THEN** las únicas peticiones a otros dominios son imágenes de OpenStreetMap, y solo desde el detalle

#### Scenario: Lo que recibe el proveedor

- **WHEN** se carga una imagen del mapa
- **THEN** la petición indica la dirección de la instalación, pero no la de la ruta que se está viendo

### Requirement: Restaurar desde la importación

La web SHALL permitir restaurar cada ruta que la importación encuentre en la papelera, sin volver a elegir el archivo mientras siga abierta la página.

#### Scenario: Restaurar una de la papelera

- **WHEN** se pulsa «Restaurar» en una ruta que está en la papelera
- **THEN** su resultado pasa a restaurada, con sus cifras y un enlace al detalle, sin cambiar los demás

#### Scenario: Aviso de la actualización

- **WHEN** la ruta restaurada se actualiza con el JSON
- **THEN** el resultado lo indica

#### Scenario: Fallo al restaurar

- **WHEN** la ruta ya no está en la papelera al pulsar «Restaurar»
- **THEN** se ve el motivo en ese resultado y los demás no cambian

### Requirement: Inicio según la sesión

La web SHALL mostrar en el inicio el panel de estadísticas a quien tenga la sesión iniciada y la presentación a quien no.

#### Scenario: Inicio con sesión

- **WHEN** una persona con la sesión iniciada abre el inicio
- **THEN** ve su panel, sin que antes aparezca la presentación

#### Scenario: Cerrar sesión desde el panel

- **WHEN** se cierra la sesión desde el panel
- **THEN** se ve la presentación, sin ningún dato de la cuenta

#### Scenario: Inicio con la contraseña temporal

- **WHEN** abre el inicio quien tiene pendiente cambiar la contraseña
- **THEN** se le pide cambiarla y después ve el panel

#### Scenario: Inicio sin poder comprobar la sesión

- **WHEN** la API no responde al abrir el inicio
- **THEN** se ve la presentación con el aviso de servicio no disponible y, al recuperarse y reintentar, el panel si había sesión

#### Scenario: Falla solo la consulta de la sesión

- **WHEN** el servicio responde, pero no la consulta de la sesión
- **THEN** se ve la presentación con «No se puede comprobar la sesión.» y «Reintentar», que muestra el panel si había sesión
