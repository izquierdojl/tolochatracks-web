# Spec Delta

## ADDED Requirements

### Requirement: Vista de tarjetas

La web SHALL ofrecer el historial en una cuadrícula de tarjetas, agrupadas por meses, con el trazado en grande, el nombre o la actividad, la fecha, la actividad, la distancia, el tiempo activo, el desnivel positivo y las etiquetas. SHALL ofrecer los mismos filtros, totales y carga por páginas que la lista.

#### Scenario: Ver las tarjetas

- **WHEN** una persona con rutas elige «Tarjetas»
- **THEN** ve los totales y sus rutas agrupadas por meses con esos datos, y cada una lleva a su detalle

#### Scenario: Cambiar entre lista y tarjetas

- **WHEN** se pasa de una vista a otra con filtros, dos páginas cargadas y rutas seleccionadas
- **THEN** se conservan los filtros, las rutas cargadas y la selección

#### Scenario: Cargar más tarjetas

- **WHEN** hay más rutas de las mostradas y se pulsa «Cargar más»
- **THEN** se añaden las siguientes sin perder las anteriores ni el foco

#### Scenario: Tarjeta sin miniatura

- **WHEN** una ruta no tiene miniatura
- **THEN** su tarjeta muestra en grande el icono de su actividad

#### Scenario: Estados de las tarjetas

- **WHEN** la cuenta no tiene rutas, ninguna cumple el filtro o falla la consulta
- **THEN** se ve lo mismo que en la lista en cada caso

#### Scenario: Tarjetas sin terceros

- **WHEN** se recorren las tarjetas
- **THEN** el navegador no pide nada a otros dominios

#### Scenario: Tarjetas accesibles

- **WHEN** se usa solo el teclado a 360 píxeles de ancho, con nombres y etiquetas largos
- **THEN** las tarjetas ocupan una columna, sin desplazamiento horizontal, y cada una se abre con el foco visible y anuncia sus cifras

### Requirement: Vista por defecto del historial

El historial SHALL abrirse en la vista configurada en la cuenta cuando la dirección no indique una válida. Cambiar de vista en la página SHALL NOT cambiar la configurada.

#### Scenario: Abrir la vista configurada

- **WHEN** una persona con «Calendario» como vista por defecto abre «Rutas»
- **THEN** ve el calendario mensual

#### Scenario: Cuenta sin elegir vista

- **WHEN** abre «Rutas» quien nunca ha elegido vista
- **THEN** ve la lista

#### Scenario: Vista en la dirección

- **WHEN** con «Tarjetas» por defecto se pasa a «Lista», se abre una ruta, se vuelve atrás y se recarga
- **THEN** se sigue viendo la lista, y al pulsar «Rutas» en la navegación se ven las tarjetas

#### Scenario: Vista no válida

- **WHEN** la dirección indica una vista que no existe
- **THEN** se ignora y se ve la configurada

#### Scenario: Fechas con el calendario por defecto

- **WHEN** con «Calendario» por defecto se abre una dirección con fechas y sin vista, y después se pasa a «Lista»
- **THEN** el calendario no aplica las fechas y la lista sí

## MODIFIED Requirements

### Requirement: Selección de varias rutas

La lista y las tarjetas SHALL permitir seleccionar hasta 100 de las rutas cargadas para etiquetarlas o enviarlas a la papelera. El calendario SHALL NOT ofrecer selección.

#### Scenario: Seleccionar todas

- **WHEN** hay 25 rutas cargadas de 60 y se pulsa «Seleccionar todas»
- **THEN** se seleccionan las 25 y se indica cuántas son

#### Scenario: Máximo de la selección

- **WHEN** hay 125 rutas cargadas y se pulsa «Seleccionar todas»
- **THEN** se seleccionan las 100 primeras y se explica el máximo

#### Scenario: Cambiar los filtros

- **WHEN** se cambia un filtro con rutas seleccionadas
- **THEN** la selección se vacía y se anuncia

#### Scenario: Etiquetar la selección

- **WHEN** se seleccionan dos rutas, se añade una etiqueta y se quita otra
- **THEN** la lista muestra el cambio en ambas sin perder las páginas cargadas

#### Scenario: Fallo de una acción

- **WHEN** falla la acción, por ejemplo porque una ruta ya no está disponible
- **THEN** se ve el motivo, no cambia ninguna ruta y la selección se conserva

#### Scenario: Selección accesible

- **WHEN** se usa solo el teclado a 360 píxeles de ancho
- **THEN** se puede entrar en la selección, marcar rutas, aplicar una acción y salir con el foco visible, y cada casilla se identifica con su ruta

#### Scenario: Selección en tarjetas

- **WHEN** en «Tarjetas» se seleccionan dos rutas y se envían a la papelera
- **THEN** se pide confirmación como en la lista y, al confirmar, desaparecen y las demás tarjetas siguen cargadas
