# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Página de la cuenta propia`
- TO: `### Requirement: Página de configuración`

## MODIFIED Requirements

### Requirement: Páginas privadas

La web SHALL mostrar sin sesión solo la portada, la pantalla de acceso y el aviso de página inexistente. Para las demás SHALL pedir entrar y volver después a la dirección solicitada, siempre dentro de la propia web. Sin una dirección solicitada, tras entrar SHALL ir al inicio, que con sesión es el panel de estadísticas.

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

### Requirement: Navegación según la cuenta

La web SHALL mostrar «Entrar» sin sesión y, con ella, un menú de usuario con el nombre, el correo, «Configuración» y «Cerrar sesión». El enlace a la gestión de cuentas SHALL estar en ese menú y mostrarse solo a administradores.

#### Scenario: Persona sin permisos

- **WHEN** entra una persona que no es administradora y abre la dirección de gestión
- **THEN** no ve el enlace en el menú de usuario y la página le indica que no tiene permiso

#### Scenario: Administrador

- **WHEN** entra un administrador y abre el menú de usuario
- **THEN** ve el enlace y accede a la gestión de cuentas

#### Scenario: Navegación en el móvil

- **WHEN** un administrador usa la web con 360 píxeles de ancho
- **THEN** alcanza todos los enlaces y acciones, también los del menú de usuario, sin desplazamiento horizontal

### Requirement: Página de configuración

La web SHALL permitir a cada persona cambiar en «Configuración» su avatar, su nombre, su zona horaria, la vista por defecto del historial y su contraseña, y SHALL mostrar su correo sin poder editarlo.

#### Scenario: Guardar los datos

- **WHEN** cambia el nombre y la zona horaria y guarda
- **THEN** se confirma el cambio y el menú de usuario muestra el nombre nuevo sin recargar

#### Scenario: Uso con teclado de los formularios

- **WHEN** se usa solo el teclado en el acceso, la configuración y la gestión
- **THEN** se completan todas las operaciones con el foco visible, y los errores quedan asociados a su campo

#### Scenario: Elegir la vista por defecto

- **WHEN** elige «Tarjetas» como vista por defecto
- **THEN** se guarda sin pulsar otro botón, se confirma, y el enlace «Rutas» abre las tarjetas

#### Scenario: Fallo al guardar la vista

- **WHEN** falla el guardado de la vista elegida
- **THEN** se ve el motivo y vuelve a quedar marcada la anterior

#### Scenario: Datos sin guardar

- **WHEN** escribe otro nombre y, sin guardarlo, cambia el avatar o la vista
- **THEN** el nombre escrito sigue en el formulario y no se guarda

#### Scenario: Configuración en el móvil

- **WHEN** se abre la página con 360 píxeles de ancho y un nombre y un correo largos
- **THEN** no hay desplazamiento horizontal

## ADDED Requirements

### Requirement: Menú de usuario

El menú de usuario SHALL abrirse al pulsar el avatar o el nombre en la cabecera, SHALL poder usarse con teclado y lector de pantalla, y SHALL NOT cerrar la sesión hasta que se elija «Cerrar sesión».

#### Scenario: Abrir y cerrar el menú

- **WHEN** se abre el menú y se pulsa Escape, se pulsa fuera o se elige un enlace
- **THEN** el menú se cierra, y con Escape el foco vuelve al control que lo abrió

#### Scenario: Cerrar sesión desde el menú

- **WHEN** se abre el menú y se elige «Cerrar sesión»
- **THEN** se cierra la sesión y se ve la presentación, sin ningún dato de la cuenta

#### Scenario: Fallo al cerrar la sesión

- **WHEN** falla el cierre de la sesión
- **THEN** se avisa, y la sesión y el menú siguen disponibles

#### Scenario: Menú con teclado

- **WHEN** se usa solo el teclado
- **THEN** se abre el menú, se recorren sus opciones con el foco visible y se elige una, y el control anuncia de quién es y si está abierto

#### Scenario: Menú con la contraseña temporal

- **WHEN** entra quien tiene pendiente cambiar la contraseña y abre el menú
- **THEN** solo se le ofrece «Cerrar sesión»

### Requirement: Avatar en la web

La web SHALL mostrar el avatar en el menú de usuario y en «Configuración» o, si no hay, las iniciales. SHALL preparar en el navegador la foto elegida, recortada en cuadrado por el centro y sin datos ocultos, antes de enviarla.

#### Scenario: Poner un avatar

- **WHEN** una persona elige una foto apaisada de varios megas
- **THEN** se guarda recortada por el centro sin pulsar otro botón, se confirma y aparece en la cabecera sin recargar

#### Scenario: Foto girada

- **WHEN** elige una foto cuya orientación se indica en sus metadatos
- **THEN** el avatar se ve derecho

#### Scenario: Foto con ubicación

- **WHEN** elige una foto que contiene las coordenadas donde se hizo
- **THEN** lo que se envía al servidor no las contiene

#### Scenario: Quitar el avatar

- **WHEN** pulsa «Quitar»
- **THEN** vuelven a verse sus iniciales en la página y en la cabecera

#### Scenario: Sin avatar

- **WHEN** una persona llamada «Ana del Pinar» no tiene avatar, o este no se puede cargar
- **THEN** se ven las iniciales «AD» con un contraste suficiente en ambos temas

#### Scenario: Imagen ilegible

- **WHEN** elige un archivo que el navegador no puede leer como imagen o que supera 25 MB
- **THEN** no se envía nada, se explica el motivo y se conserva el avatar anterior

#### Scenario: Fallo al guardar el avatar

- **WHEN** falla el envío de la foto
- **THEN** se ve el motivo, se conserva el avatar anterior y se puede volver a intentar

### Requirement: Información de la aplicación

La web SHALL mostrar en «Configuración» una sección «Acerca de» con la presentación, la versión instalada y un enlace a la documentación de la API. La portada SHALL enlazar también esa documentación. La navegación SHALL NOT incluir «Acerca de».

#### Scenario: Acerca de en la configuración

- **WHEN** una persona abre «Configuración»
- **THEN** ve la presentación, la versión que indica el estado del servicio y el enlace a la documentación

#### Scenario: Versión no disponible

- **WHEN** no se puede consultar el estado del servicio
- **THEN** la sección indica que la versión no está disponible y el resto se ve igual

#### Scenario: Documentación desde la portada

- **WHEN** se abre la portada sin sesión
- **THEN** hay un enlace a la documentación de la API y ninguno a «Acerca de»

### Requirement: Direcciones anteriores

La web SHALL seguir atendiendo las direcciones `/cuenta` y `/acerca`, llevando a la página que las sustituye.

#### Scenario: Dirección anterior de la cuenta

- **WHEN** se abre `/cuenta`, con sesión o entrando después
- **THEN** se ve «Configuración» en `/configuracion`

#### Scenario: Dirección anterior de «Acerca de»

- **WHEN** se abre `/acerca`
- **THEN** con sesión se ve la sección «Acerca de» de «Configuración» y, sin ella, la portada

#### Scenario: Volver atrás desde una dirección anterior

- **WHEN** se llega a una dirección anterior desde otra página y se vuelve atrás
- **THEN** se ve la página de la que se venía
