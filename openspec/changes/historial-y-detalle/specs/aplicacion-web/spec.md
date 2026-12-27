# Spec Delta

## ADDED Requirements

### Requirement: Acceso al historial y al detalle

La web SHALL mostrar en la navegación el enlace «Rutas» a quien tenga la sesión iniciada, y SHALL enlazar con su detalle cada ruta importada, reemplazada o repetida en el resultado de una importación.

#### Scenario: Enlace «Rutas»

- **WHEN** se compara la navegación con y sin sesión
- **THEN** «Rutas» aparece solo con la sesión iniciada

#### Scenario: De la importación al detalle

- **WHEN** termina la importación de una ruta nueva o repetida
- **THEN** su resultado incluye un enlace que abre el detalle

### Requirement: Peticiones a terceros

La web SHALL NOT pedir nada a otros dominios, salvo las imágenes de fondo del mapa elegido en el detalle de una ruta.

#### Scenario: Solo el mapa elegido

- **WHEN** se recorren el historial, el calendario y el detalle con OpenStreetMap elegido
- **THEN** las únicas peticiones a otros dominios son imágenes de OpenStreetMap, y solo desde el detalle

#### Scenario: Lo que recibe el proveedor

- **WHEN** se carga una imagen del mapa
- **THEN** la petición indica la dirección de la instalación, pero no la de la ruta que se está viendo

## MODIFIED Requirements

### Requirement: Páginas privadas

La web SHALL mostrar sin sesión solo la portada, «Acerca de», la pantalla de acceso y el aviso de página inexistente. Para las demás SHALL pedir entrar y volver después a la dirección solicitada, siempre dentro de la propia web. Sin una dirección solicitada, tras entrar SHALL ir al historial.

#### Scenario: Dirección privada sin sesión

- **WHEN** se abre una dirección privada sin sesión y se entra
- **THEN** se ve la página pedida

#### Scenario: Entrar sin destino

- **WHEN** se entra desde la portada
- **THEN** se va al historial

#### Scenario: Destino externo

- **WHEN** la dirección de vuelta apunta a otro sitio
- **THEN** tras entrar se va al historial

#### Scenario: Sesión ya iniciada

- **WHEN** se abre la pantalla de acceso con la sesión iniciada
- **THEN** se va al historial
