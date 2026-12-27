# aplicacion-web Specification

## Purpose
Define la estructura visual de TolochaTracks en el navegador: identidad, tema, adaptación a pantallas, accesibilidad y estados generales.

## Requirements

### Requirement: Identidad de Tolocha

La web SHALL presentarse en español con el nombre TolochaTracks, un emblema propio y una paleta inspirada en los pinos y montes de la sierra de Tolocha.

#### Scenario: Página de inicio

- **WHEN** una persona abre la web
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

La web SHALL mostrar sin sesión solo la portada, «Acerca de», la pantalla de acceso y el aviso de página inexistente. Para las demás SHALL pedir entrar y volver después a la dirección solicitada, siempre dentro de la propia web.

#### Scenario: Dirección privada sin sesión

- **WHEN** se abre una dirección privada sin sesión y se entra
- **THEN** se ve la página pedida

#### Scenario: Destino externo

- **WHEN** la dirección de vuelta apunta a otro sitio
- **THEN** tras entrar se va a la portada

#### Scenario: Sesión ya iniciada

- **WHEN** se abre la pantalla de acceso con la sesión iniciada
- **THEN** se va a la portada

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
