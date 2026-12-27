# panel-estadisticas Specification

## Purpose

Permite a cada persona saber cuánto ha hecho en una semana, un mes o un año, cómo se reparte entre actividades y cuáles son sus mejores marcas.

## Requirements

### Requirement: Estadísticas de un periodo

La API SHALL devolver, para la semana, el mes o el año que contiene una fecha, el primer y el último día del periodo, sus totales, sus tramos y su reparto por actividad. La semana SHALL ir de lunes a domingo. Los tramos SHALL ser los días de la semana o del mes, o los doce meses del año, también los que no tienen rutas.

#### Scenario: Semana entre dos años

- **WHEN** se pide la semana del 31 de diciembre de 2026
- **THEN** el periodo va del 28 de diciembre de 2026 al 3 de enero de 2027 y tiene siete tramos

#### Scenario: Mes por días

- **WHEN** se pide febrero de 2028 y hay rutas solo en dos días
- **THEN** se reciben 29 tramos en orden, y los 27 sin rutas tienen rutas, distancia, tiempo y desnivel a 0

#### Scenario: Año por meses

- **WHEN** se pide un año con dos rutas en mayo y una en junio
- **THEN** se reciben doce tramos, con las sumas de mayo y de junio en los suyos, y los totales suman las tres

#### Scenario: Periodo por defecto

- **WHEN** no se indican ni el periodo ni la fecha
- **THEN** se recibe el mes actual en la zona horaria de la cuenta

#### Scenario: Parámetros no válidos

- **WHEN** se pide un periodo o una actividad desconocidos, una fecha que no existe o una etiqueta que no es un identificador
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y el campo afectado

### Requirement: Día de cada ruta en el panel

Una ruta SHALL contar entera en el día en que empezó, según la zona horaria actual de la cuenta.

#### Scenario: Ruta que cruza la medianoche

- **WHEN** una ruta empieza a las 23:30 del 31 de mayo y termina el 1 de junio, en la zona de la cuenta
- **THEN** cuenta entera el 31 de mayo y no aparece en junio

#### Scenario: Otra zona horaria

- **WHEN** una ruta empezó a las 23:30 UTC del 30 de abril y la cuenta pasa de `UTC` a `Europe/Madrid`
- **THEN** deja de contar en abril y cuenta en mayo

### Requirement: Cifras del panel

Los totales, cada tramo y cada actividad SHALL incluir el número de rutas, la distancia, el tiempo activo, el desnivel positivo y cuántas rutas no tienen altitud.

#### Scenario: Mismas sumas que el historial

- **WHEN** se comparan los totales de un mes en el panel y en el historial con la misma actividad y las mismas etiquetas
- **THEN** coinciden las rutas, la distancia y el tiempo activo

### Requirement: Velocidad media del panel

La velocidad media SHALL ser la distancia sumada entre el tiempo activo sumado. SHALL darse siempre en cada actividad del reparto, y en los totales y los tramos solo al filtrar por una actividad. Sin tiempo activo SHALL quedar sin valor.

#### Scenario: Media de varias rutas

- **WHEN** dos rutas de bicicleta suman 10 km en 1 hora y 30 km en 2 horas
- **THEN** la velocidad media es de 40 km entre 3 horas, no la media de las dos velocidades

#### Scenario: Media sin elegir actividad

- **WHEN** no se filtra por actividad
- **THEN** los totales y los tramos no tienen velocidad media, y cada actividad del reparto sí

#### Scenario: Tramo sin rutas

- **WHEN** se filtra por una actividad y un tramo no tiene rutas
- **THEN** su velocidad media queda sin valor, no a 0

### Requirement: Rutas sin altitud

El desnivel positivo SHALL sumar solo las rutas con altitud. Si hay rutas y ninguna la tiene, SHALL quedar sin valor.

#### Scenario: Algunas sin altitud

- **WHEN** en un mes hay tres rutas y una no tiene altitud
- **THEN** el desnivel suma las otras dos y se indica que falta una

#### Scenario: Ninguna con altitud

- **WHEN** ninguna de las rutas del periodo tiene altitud
- **THEN** el desnivel queda sin valor

#### Scenario: Ruta llana con altitud

- **WHEN** la única ruta del periodo tiene altitud y no acumula desnivel
- **THEN** el desnivel es 0 y no falta ninguna

### Requirement: Filtros del panel

Las estadísticas y los récords SHALL poder limitarse a una actividad y a las rutas que tengan todas las etiquetas indicadas. El reparto SHALL respetar las etiquetas e ignorar la actividad.

#### Scenario: Actividad y etiquetas

- **WHEN** se piden una actividad y dos etiquetas
- **THEN** los totales, los tramos y los récords solo cuentan las rutas de esa actividad que tienen ambas

#### Scenario: Reparto con una actividad elegida

- **WHEN** en un periodo hay rutas de senderismo y de bicicleta y se filtra por senderismo
- **THEN** los totales son los de senderismo y el reparto incluye las dos

#### Scenario: Etiqueta desconocida

- **WHEN** se filtra por una etiqueta que no existe o es de otra cuenta
- **THEN** en ambos casos la respuesta es la misma: 200, con las sumas a 0 y sin récords

### Requirement: Récords

La API SHALL devolver las rutas con mayor distancia, mayor tiempo activo y mayor desnivel positivo de todo el historial de la cuenta, con su valor, nombre, actividad e inicio. Un récord SHALL exigir un valor mayor que cero y, en el desnivel, que la ruta tenga altitud.

#### Scenario: Récords históricos

- **WHEN** la ruta más larga es de hace cinco años
- **THEN** es el récord de distancia

#### Scenario: Empate

- **WHEN** dos rutas tienen la misma distancia, la mayor
- **THEN** el récord es la que empezó antes

#### Scenario: Récord sin valor

- **WHEN** ninguna ruta tiene desnivel positivo
- **THEN** ese récord no tiene ruta y los demás sí

### Requirement: Privacidad del panel

Las estadísticas y los récords SHALL incluir solo rutas de la cuenta de la sesión que no estén en la papelera.

#### Scenario: Rutas ajenas en el panel

- **WHEN** dos cuentas tienen rutas el mismo mes y una de ellas, administradora, pide las estadísticas y los récords
- **THEN** solo recibe los suyos, sin ningún dato ni recuento de la otra

#### Scenario: Papelera y panel

- **WHEN** la ruta más larga se envía a la papelera y después se restaura
- **THEN** deja de contar en las sumas y en los récords, y después vuelve a contar

#### Scenario: Panel sin sesión

- **WHEN** se piden las estadísticas o los récords sin sesión
- **THEN** se responde 401

### Requirement: Página del panel

La web SHALL mostrar los totales del periodo, la gráfica, el reparto y un bloque «Récords de siempre», y SHALL permitir elegir semana, mes o año y pasar al anterior y al siguiente.

#### Scenario: Ver el panel

- **WHEN** una persona con rutas este mes abre el inicio
- **THEN** ve el mes actual con sus totales, la gráfica de distancia por días, el reparto y los récords

#### Scenario: Cambiar de periodo

- **WHEN** se pasa al mes anterior y después se elige «Año»
- **THEN** cambian el título, los totales, la gráfica y el reparto, y los récords siguen siendo los mismos

#### Scenario: Aviso de rutas sin altitud

- **WHEN** dos de las nueve rutas del periodo no tienen altitud
- **THEN** junto al desnivel se lee «2 de 9 rutas sin altitud» y, si no la tuviera ninguna, el desnivel sería «—»

#### Scenario: Del récord a su ruta

- **WHEN** se pulsa un récord
- **THEN** se abre el detalle de esa ruta, y antes se veían su valor, su fecha y su actividad

### Requirement: Gráfica del panel

La gráfica SHALL mostrar una cifra cada vez: rutas, distancia, tiempo, desnivel o media. La media SHALL mostrarse en min/km para correr, caminar y senderismo y en km/h para las demás, y solo con una actividad elegida.

#### Scenario: Elegir la cifra

- **WHEN** se elige «Desnivel»
- **THEN** la gráfica cambia a metros de desnivel, con barra a cero en los días sin rutas

#### Scenario: Media no disponible

- **WHEN** la actividad es «Todas»
- **THEN** la opción de la media está desactivada y se lee «Elige una actividad para ver la media»

#### Scenario: Ritmo o velocidad

- **WHEN** se ve la media de senderismo y después la de bicicleta
- **THEN** la primera está en min/km y la segunda en km/h, con huecos en los días sin rutas

#### Scenario: Volver a todas las actividades

- **WHEN** se está viendo la media y se elige «Todas»
- **THEN** la gráfica pasa a distancia

### Requirement: Reparto en la página

La web SHALL mostrar las actividades con rutas en el periodo, con sus cinco cifras y su porcentaje, y SHALL resaltar la elegida en el filtro sin depender solo del color.

#### Scenario: Comparar actividades

- **WHEN** en el periodo hay rutas de dos actividades y se elige una en el filtro
- **THEN** se ven las dos, con la media de cada una en su unidad, y la elegida aparece señalada

### Requirement: Dirección del panel

La web SHALL conservar en la dirección el periodo, la fecha, la cifra y los filtros, con las etiquetas por identificador, y SHALL ignorar solo los valores no válidos.

#### Scenario: Recargar y volver

- **WHEN** se eligen un año y dos filtros, se abre un récord y se vuelve atrás
- **THEN** se ve lo mismo que antes, también al recargar

#### Scenario: Dirección del panel manipulada

- **WHEN** la dirección contiene una actividad desconocida y un mes y una etiqueta válidos
- **THEN** se ignora la actividad y se aplican el mes y la etiqueta

### Requirement: Estados del panel

La web SHALL distinguir la carga, el error, la cuenta sin rutas, el periodo sin rutas y los filtros sin resultados.

#### Scenario: Panel de una cuenta sin rutas

- **WHEN** la cuenta no tiene rutas
- **THEN** se explica y se ofrece importar, sin gráfica ni récords

#### Scenario: Periodo sin rutas

- **WHEN** la cuenta tiene rutas, pero ninguna en el periodo
- **THEN** se lee «No hay rutas en este periodo.», y las flechas, los filtros y los récords siguen disponibles

#### Scenario: Filtros del panel sin resultados

- **WHEN** en el periodo hay rutas, pero ninguna cumple los filtros
- **THEN** se lee «Ninguna ruta de este periodo cumple los filtros.» y un botón los quita sin cambiar de periodo

#### Scenario: Fallo al cargar el panel

- **WHEN** falla la consulta del periodo o la de los récords
- **THEN** en su lugar se ve el error con la opción «Reintentar», y la otra parte sigue visible

### Requirement: Panel accesible

El panel SHALL poder usarse con teclado, desde 360 píxeles de ancho y con lector de pantalla.

#### Scenario: Panel con teclado

- **WHEN** se usa solo el teclado
- **THEN** se puede cambiar de periodo, filtrar, elegir la cifra, recorrer la gráfica y abrir un récord con el foco visible

#### Scenario: Panel en el móvil

- **WHEN** se ve el panel a 360 píxeles, con un mes de 31 días y nombres largos
- **THEN** no hay desplazamiento horizontal y se leen las cifras

#### Scenario: Gráfica descrita

- **WHEN** un lector de pantalla recorre la gráfica
- **THEN** encuentra una tabla con cada día o mes y su valor
