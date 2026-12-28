# Spec Delta

## MODIFIED Requirements

### Requirement: Navegación según la cuenta

La web SHALL mostrar «Entrar» sin sesión y, con ella, un menú de usuario con el nombre, el correo, «Registro», «Configuración» y «Cerrar sesión». El enlace a la gestión de cuentas SHALL estar en ese menú y mostrarse solo a administradores.

#### Scenario: Persona sin permisos

- **WHEN** entra una persona que no es administradora y abre la dirección de gestión
- **THEN** no ve el enlace en el menú de usuario y la página le indica que no tiene permiso

#### Scenario: Administrador

- **WHEN** entra un administrador y abre el menú de usuario
- **THEN** ve el enlace y accede a la gestión de cuentas

#### Scenario: Navegación en el móvil

- **WHEN** un administrador usa la web con 360 píxeles de ancho
- **THEN** alcanza todos los enlaces y acciones, también los del menú de usuario, sin desplazamiento horizontal

#### Scenario: Enlace «Registro»

- **WHEN** una persona abre el menú de usuario y elige «Registro»
- **THEN** ve la página con la actividad de su cuenta
