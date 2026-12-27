# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Identidad de Tolocha

La web SHALL presentarse en español con el nombre TolochaTracks, un emblema propio y una paleta inspirada en los pinos y montes de la sierra de Tolocha.

#### Scenario: Página de inicio

- **WHEN** una persona abre la web sin sesión
- **THEN** ve el nombre, el emblema, la ilustración de la sierra y una breve presentación en español

#### Scenario: Sin recursos de terceros

- **WHEN** se carga la página de inicio
- **THEN** el navegador no pide fuentes, imágenes ni programas a otros dominios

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
