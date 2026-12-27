# Spec Delta

## ADDED Requirements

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
