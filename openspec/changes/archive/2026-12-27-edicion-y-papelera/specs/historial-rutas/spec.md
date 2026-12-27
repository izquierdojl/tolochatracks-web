# Spec Delta

## ADDED Requirements

### Requirement: Búsqueda por texto

El listado y el calendario SHALL poder limitarse a las rutas cuyo nombre o cuyas notas contengan todas las palabras de un texto, de hasta 200 caracteres, en cualquier orden y sin distinguir mayúsculas ni acentos.

#### Scenario: Sin mayúsculas ni acentos

- **WHEN** se busca «penarroya aragon» y una ruta se llama «Subida a Peñarroya» y tiene «Bajo Aragón» en las notas
- **THEN** se recibe esa ruta

#### Scenario: Falta una palabra

- **WHEN** una ruta contiene solo una de las dos palabras buscadas
- **THEN** no se recibe

#### Scenario: Caracteres especiales

- **WHEN** se busca «100%» y hay una ruta con «100 km» y otra con «al 100%»
- **THEN** solo se recibe la segunda

#### Scenario: Texto vacío o demasiado largo

- **WHEN** el texto solo tiene espacios o supera los 200 caracteres
- **THEN** en el primer caso no se filtra y en el segundo se responde 400 con el código `VALIDATION_ERROR`

### Requirement: Filtro por etiquetas

El listado y el calendario SHALL poder limitarse a las rutas que tengan todas las etiquetas indicadas. El texto y las etiquetas SHALL combinarse con los demás filtros, y los totales SHALL corresponder al resultado.

#### Scenario: Varias etiquetas

- **WHEN** se filtra por «Pirineos» y «Con nieve»
- **THEN** solo se reciben las rutas que tienen ambas

#### Scenario: Todos los filtros a la vez

- **WHEN** se combinan actividad, fechas, texto y etiqueta, con más de una página de resultados
- **THEN** todas las páginas y los totales corresponden a las rutas que cumplen todo

#### Scenario: Etiqueta inexistente o ajena

- **WHEN** se filtra por una etiqueta que no existe o es de otra cuenta
- **THEN** se recibe una lista vacía en ambos casos

### Requirement: Selección de varias rutas

La lista SHALL permitir seleccionar hasta 100 de las rutas cargadas para etiquetarlas o enviarlas a la papelera. El calendario SHALL NOT ofrecer selección.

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

## MODIFIED Requirements

### Requirement: Listado de rutas

La API SHALL devolver las rutas de la cuenta de la sesión, de la más reciente a la más antigua y por páginas de 25. De cada una SHALL indicar identificador, nombre, actividad, inicio, distancia, tiempo activo, velocidad media total, desnivel positivo, miniatura y etiquetas. SHALL NOT incluir las rutas de la papelera.

#### Scenario: Páginas

- **WHEN** una cuenta tiene 60 rutas, dos de ellas con el mismo inicio, y se piden todas las páginas
- **THEN** se reciben 25, 25 y 10 rutas en orden, sin repetir ni omitir ninguna

#### Scenario: Importar entre dos páginas

- **WHEN** se importa una ruta más reciente después de pedir la primera página
- **THEN** la segunda continúa donde acabó la primera

#### Scenario: Cuenta sin rutas

- **WHEN** la cuenta no tiene rutas
- **THEN** se recibe una lista vacía con los totales a 0

#### Scenario: Página no válida

- **WHEN** se pide una página con una referencia que la API no ha dado
- **THEN** se responde 400 con el código `VALIDATION_ERROR`

#### Scenario: Etiquetas en el listado

- **WHEN** una ruta tiene dos etiquetas y otra ninguna
- **THEN** la primera las incluye por orden alfabético y la segunda, una lista vacía

### Requirement: Consulta del calendario

La API SHALL devolver, para un mes y con los filtros opcionales de actividad, texto y etiquetas, los totales y los días con rutas. De cada día SHALL indicar cuántas rutas hay, sus actividades y la distancia total.

#### Scenario: Mes con rutas

- **WHEN** se pide un mes con dos rutas el mismo día y otra en un día distinto
- **THEN** se reciben esos dos días con sus sumas, y los totales del mes

#### Scenario: Mes sin indicar

- **WHEN** no se indica el mes
- **THEN** se recibe el de la ruta más reciente que cumple el filtro o, si no hay ninguna, el actual en la zona horaria de la cuenta

#### Scenario: Mes vacío

- **WHEN** se pide un mes sin rutas
- **THEN** se recibe sin días y con los totales a 0

#### Scenario: Calendario con texto y etiquetas

- **WHEN** se pide un mes con un texto y una etiqueta
- **THEN** los días y los totales solo cuentan las rutas que cumplen ambos

### Requirement: Filtros en la página

La web SHALL permitir filtrar por actividad, fechas, texto y etiquetas, con accesos a «Este mes» y «Este año», y SHALL conservar los filtros en la dirección de la página.

#### Scenario: Filtrar y volver

- **WHEN** se filtra, se abre una ruta y se vuelve atrás
- **THEN** los filtros y los resultados siguen aplicados, también al recargar

#### Scenario: Filtro sin resultados

- **WHEN** ninguna ruta cumple el filtro
- **THEN** se indica y se ofrece quitarlo

#### Scenario: Dirección manipulada

- **WHEN** la dirección contiene una actividad, una fecha o una etiqueta no válida
- **THEN** ese filtro se ignora y la página funciona

#### Scenario: Buscar mientras se escribe

- **WHEN** se escribe un texto en la búsqueda
- **THEN** los resultados se actualizan al dejar de escribir, sin perder el foco, y se anuncia cuántas rutas hay

#### Scenario: Filtrar por etiquetas en la página

- **WHEN** se eligen dos etiquetas y después se quita una
- **THEN** los resultados y la dirección cambian con cada una, también al recargar

### Requirement: Calendario en la página

La web SHALL mostrar un mes en cuadrícula, de lunes a domingo, con las actividades y la distancia de cada día, y SHALL permitir cambiar de mes y ver debajo las rutas del día elegido.

#### Scenario: Elegir un día

- **WHEN** se pulsa un día con rutas
- **THEN** aparecen debajo, también si solo hay una, y cada una lleva a su detalle

#### Scenario: Cambiar de mes

- **WHEN** se pasa al mes anterior o al siguiente
- **THEN** cambian los días y los totales, y la dirección conserva el mes

#### Scenario: Filtros del calendario

- **WHEN** se pasa de la lista al calendario con actividad, texto, etiquetas y fechas elegidos
- **THEN** se mantienen la actividad, el texto y las etiquetas, y las fechas no se aplican, y al volver a la lista siguen elegidas
