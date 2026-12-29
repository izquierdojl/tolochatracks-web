# historial-rutas Specification

## Purpose
Permite a cada persona encontrar y repasar las rutas de su cuenta, en lista o en calendario, y saber cuánto suman las que cumplen un filtro.

## Requirements

### Requirement: Listado de rutas

La API SHALL devolver las rutas de la cuenta de la sesión, de la más reciente a la más antigua y por páginas de 25. De cada una SHALL indicar identificador, nombre, actividad, inicio, distancia, tiempo activo, velocidad media total, desnivel positivo, miniatura, etiquetas y accesorios. SHALL NOT incluir las rutas de la papelera.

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

#### Scenario: Accesorios en el listado

- **WHEN** una ruta tiene dos accesorios y otra ninguno
- **THEN** la primera los incluye por orden alfabético del modelo y la segunda, una lista vacía

### Requirement: Filtros

El listado SHALL poder limitarse a una actividad y a un intervalo de fechas, ambas incluidas. El día de una ruta SHALL ser el de su inicio en la zona horaria de la cuenta.

#### Scenario: Actividad y fechas

- **WHEN** se pide una actividad entre dos fechas
- **THEN** solo se reciben las rutas de esa actividad que empezaron en esos días, incluidos el primero y el último

#### Scenario: Medianoche en la zona de la cuenta

- **WHEN** una ruta empezó a las 23:30 UTC del 30 de abril y la cuenta usa `Europe/Madrid`
- **THEN** pertenece al 1 de mayo

#### Scenario: Cambio de hora

- **WHEN** se filtra por el día en que cambia la hora
- **THEN** se reciben todas las rutas de ese día, aunque dure 23 o 25 horas

#### Scenario: Cambio de zona horaria

- **WHEN** la persona cambia la zona horaria de su cuenta
- **THEN** las rutas se reparten por días según la nueva

#### Scenario: Fechas no válidas

- **WHEN** una fecha no existe o la inicial es posterior a la final
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y el campo afectado

### Requirement: Totales

El listado SHALL incluir el número de rutas, la distancia, el tiempo activo y el desnivel positivo de todas las que cumplen el filtro, no solo de las de la página.

#### Scenario: Totales de lo filtrado

- **WHEN** 60 rutas cumplen el filtro y se pide la primera página
- **THEN** los totales suman las 60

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

### Requirement: Miniatura

El sistema SHALL guardar al importar o reemplazar una ruta la forma de su recorrido, con un máximo de 201 puntos en posiciones relativas y sin coordenadas geográficas.

#### Scenario: Miniatura de una ruta

- **WHEN** se importa una ruta con desplazamiento
- **THEN** el listado incluye su miniatura, que conserva las proporciones y no contiene latitudes ni longitudes

#### Scenario: Miniatura al reemplazar

- **WHEN** se reemplaza una ruta por otra versión con un recorrido distinto
- **THEN** la miniatura es la de la nueva

#### Scenario: Ruta sin forma

- **WHEN** todos los puntos que cuentan están en el mismo lugar
- **THEN** la ruta se importa y queda sin miniatura

### Requirement: Privacidad del historial

El listado, los totales y el calendario SHALL incluir solo rutas de la cuenta de la sesión, también si es administradora.

#### Scenario: Rutas de otra cuenta

- **WHEN** dos cuentas tienen rutas el mismo día y una de ellas, administradora, consulta el listado y el calendario
- **THEN** solo recibe las suyas, y los totales no incluyen las de la otra

### Requirement: Página del historial

La web SHALL mostrar las rutas agrupadas por meses, con su miniatura y sus cifras en el formato de la app, los totales y un enlace al detalle de cada una.

#### Scenario: Ver el historial

- **WHEN** una persona con rutas abre la página
- **THEN** ve los totales y sus rutas con nombre o actividad, fecha, distancia, tiempo activo y velocidad media, y cada una lleva a su detalle

#### Scenario: Cargar más

- **WHEN** hay más rutas de las mostradas y pulsa «Cargar más»
- **THEN** se añaden las siguientes sin perder las anteriores ni el foco

#### Scenario: Historial vacío

- **WHEN** la cuenta no tiene rutas
- **THEN** se explica y se ofrece importar

#### Scenario: Sin miniatura

- **WHEN** una ruta no tiene miniatura
- **THEN** se ve el icono de su actividad

#### Scenario: Fallo al cargar el historial

- **WHEN** falla la consulta
- **THEN** se ve el error con la opción «Reintentar»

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

### Requirement: Historial accesible

El historial SHALL poder usarse con teclado, desde 360 píxeles de ancho y con lector de pantalla.

#### Scenario: Historial con teclado

- **WHEN** se usa solo el teclado
- **THEN** se puede filtrar, cambiar de vista y de mes, elegir un día y abrir una ruta con el foco visible

#### Scenario: Historial en el móvil

- **WHEN** se ven la lista y el calendario a 360 píxeles, con nombres largos
- **THEN** no hay desplazamiento horizontal y se distinguen los días con rutas

#### Scenario: Días descritos

- **WHEN** un lector de pantalla recorre el calendario
- **THEN** cada día con rutas anuncia su fecha, cuántas hay, sus actividades y la distancia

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

### Requirement: Consulta del calendario anual

La API SHALL devolver, para un año y con los filtros opcionales de actividad, texto y etiquetas, los totales y los días con rutas, con los mismos datos por día que el calendario mensual. SHALL incluir solo rutas de la cuenta de la sesión que no estén en la papelera.

#### Scenario: Año con rutas

- **WHEN** se pide un año con rutas el 1 de enero y el 31 de diciembre en la zona horaria de la cuenta
- **THEN** se reciben esos dos días con sus sumas y los totales del año

#### Scenario: Año sin indicar

- **WHEN** no se indica el año
- **THEN** se recibe el de la ruta más reciente que cumple el filtro o, si no hay ninguna, el actual en la zona horaria de la cuenta

#### Scenario: Año no válido

- **WHEN** se pide un año que no tiene cuatro cifras o es anterior al 1000
- **THEN** se responde 400 con el código `VALIDATION_ERROR`

#### Scenario: Calendario anual de otra cuenta

- **WHEN** dos cuentas tienen rutas el mismo año y una de ellas, administradora, pide su calendario anual
- **THEN** solo recibe sus días y sus totales, sin las rutas de su papelera

### Requirement: Calendario anual en la página

El calendario de la web SHALL poder mostrar un año, con sus doce meses en cuadrícula y los días con rutas marcados sin depender solo del color. SHALL usar los mismos filtros que la vista mensual y conservar el año en la dirección.

#### Scenario: Ver el año

- **WHEN** se elige «Año» en el calendario
- **THEN** se ven los doce meses del año que se estaba viendo, con los días con rutas marcados y los totales del año

#### Scenario: Abrir un mes

- **WHEN** se pulsa un mes de la vista anual y después se vuelve atrás
- **THEN** se abre su vista mensual con los mismos filtros, y al volver se ve el mismo año

#### Scenario: Cambiar de año

- **WHEN** se pasa al año anterior y se recarga la página
- **THEN** cambian los meses y los totales, y se sigue viendo ese año

#### Scenario: Año vacío

- **WHEN** ninguna ruta del año cumple los filtros
- **THEN** se ven los doce meses sin marcas y se lee «No hay rutas en este año.»

#### Scenario: Fallo al cargar el año

- **WHEN** falla la consulta
- **THEN** se ve el error con la opción «Reintentar»

#### Scenario: Año accesible

- **WHEN** se usan solo el teclado y un lector de pantalla a 360 píxeles de ancho
- **THEN** cada mes es un control que anuncia su nombre, cuántas rutas tiene y la distancia, y no hay desplazamiento horizontal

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
