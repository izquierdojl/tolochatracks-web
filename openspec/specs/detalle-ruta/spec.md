# detalle-ruta Specification

## Purpose
Permite a cada persona examinar una de sus rutas en la web con todo lo que muestra la app: mapa, cifras, gráficas y parciales.

## Requirements

### Requirement: Consulta del trazado

La API SHALL devolver a la persona propietaria el recorrido de una ruta para dibujarlo, separado por tramos, sin los puntos que no cuentan en las cifras y simplificado hasta un máximo de 20.000 puntos.

#### Scenario: Pausas separadas

- **WHEN** se pide el trazado de una ruta con una pausa
- **THEN** se reciben dos tramos, sin unir el final del primero con el inicio del segundo

#### Scenario: Puntos que no se dibujan

- **WHEN** la ruta tiene puntos imprecisos o saltos imposibles
- **THEN** no aparecen en el trazado

#### Scenario: Trazado fiel

- **WHEN** se simplifica una ruta de menos de 20.000 puntos
- **THEN** ningún punto que cuenta queda a más de 2 metros de un punto del trazado

#### Scenario: Trazado enorme

- **WHEN** se pide el trazado de una ruta del tamaño máximo admitido, también si cada punto forma un tramo
- **THEN** se reciben como máximo 20.000 puntos

#### Scenario: Trazado ajeno

- **WHEN** una persona, aunque sea administradora, pide el trazado de una ruta de otra cuenta
- **THEN** recibe 404 con el código `NOT_FOUND`, igual que si no existiera

### Requirement: Página de detalle

La web SHALL mostrar de cada ruta propia todas las cifras que muestra la app, con sus mismos formatos: ritmo al correr, caminar y hacer senderismo, y velocidad en las demás. Las horas SHALL verse en la zona horaria de la cuenta.

#### Scenario: Cifras completas

- **WHEN** se abre una ruta
- **THEN** se ven nombre, actividad, fecha, distancia, ritmo o velocidad media, tiempos activo y total, velocidades máxima, media total y en movimiento, desniveles, altitudes, inicio, fin y número de puntos

#### Scenario: Ruta sin altitud

- **WHEN** la ruta no tiene altitud
- **THEN** los desniveles y las altitudes se muestran como «—»

#### Scenario: Detalle de una ruta ajena

- **WHEN** se abre la dirección de una ruta ajena o inexistente
- **THEN** se ve el mismo aviso de que no existe, con un enlace al historial

#### Scenario: Fallo al cargar el detalle

- **WHEN** falla una de las consultas de la página
- **THEN** se ve el error con «Reintentar» y se conserva lo que sí se ha cargado

### Requirement: Mapa de la ruta

La web SHALL dibujar el recorrido sobre un mapa que se pueda mover y ampliar, con el inicio y el fin señalados, y SHALL mostrar la atribución del proveedor.

#### Scenario: Recorrido en el mapa

- **WHEN** se abre una ruta con una pausa
- **THEN** se ve el recorrido completo, con el inicio, el fin y la pausa sin unir

#### Scenario: Sin puntos que dibujar

- **WHEN** ningún punto de la ruta cuenta en las cifras
- **THEN** se indica que no hay recorrido que mostrar

#### Scenario: Mapa no disponible

- **WHEN** el proveedor no responde
- **THEN** el recorrido sigue visible y se avisa de que no se ha podido cargar el fondo

### Requirement: Elección del mapa

La web SHALL ofrecer OpenStreetMap, OpenTopoMap, CyclOSM y «Sin mapas», SHALL empezar con OpenStreetMap y SHALL recordar la elección en ese navegador. SHALL explicar junto al mapa qué recibe el proveedor.

#### Scenario: Primer mapa

- **WHEN** una persona abre una ruta sin haber elegido mapa
- **THEN** ve OpenStreetMap y un aviso de que ese proveedor recibe su IP, la zona que ve y la dirección de la web

#### Scenario: Cambiar de mapa

- **WHEN** elige otro proveedor
- **THEN** cambian el fondo y la atribución sin recargar, y se conserva en la siguiente visita

#### Scenario: Sin mapas

- **WHEN** elige «Sin mapas» y abre cualquier ruta
- **THEN** el recorrido se dibuja sobre un fondo liso y no se hace ninguna petición a otros dominios

### Requirement: Gráficas de la ruta

La web SHALL ofrecer las gráficas de la app: distancia por tiempo, velocidad y altitud por tiempo o por distancia, y metros por minuto.

#### Scenario: Cambiar de gráfica

- **WHEN** se elige otra gráfica u otro eje
- **THEN** se dibuja con sus unidades, y en las de distancia y por minuto no se ofrece elegir el eje

#### Scenario: Gráfica sin datos

- **WHEN** la ruta no tiene los datos de la gráfica elegida
- **THEN** se explica en su lugar

### Requirement: Punto de la gráfica en el mapa

Al recorrer una gráfica de distancia, velocidad o altitud, la web SHALL señalar en el mapa el lugar de esa muestra. SHALL funcionar con ratón, tacto y teclado.

#### Scenario: Recorrer con el ratón

- **WHEN** se señala una muestra de la gráfica de altitud
- **THEN** aparece su valor y un marcador en su lugar del mapa, y al salir desaparece

#### Scenario: Recorrer con el teclado

- **WHEN** la gráfica tiene el foco y se pulsan las flechas
- **THEN** el valor y el marcador avanzan muestra a muestra

#### Scenario: Gráfica por minuto

- **WHEN** se recorre la gráfica de metros por minuto
- **THEN** se ve el valor y no aparece ningún marcador

### Requirement: Parciales en la página

La web SHALL mostrar los parciales con los mismos pasos, columnas y destacados que la app, y SHALL recordar el paso elegido en ese navegador.

#### Scenario: Cambiar los parciales

- **WHEN** se eligen parciales de 5 minutos
- **THEN** la tabla cambia sin perder el mapa ni las gráficas, y otra ruta se abre con ese paso

#### Scenario: Muchos parciales

- **WHEN** hay más parciales de los que se muestran al principio
- **THEN** se indica cuántos faltan y se pueden ver todos

#### Scenario: Demasiados parciales en la página

- **WHEN** el paso elegido supera el límite
- **THEN** se explica y se ofrece el primer paso que cabe, sin dejar de mostrar lo demás

#### Scenario: Ruta demasiado corta

- **WHEN** la ruta no da para ningún parcial
- **THEN** se indica el mínimo necesario

### Requirement: Detalle accesible

El detalle SHALL poder usarse con teclado, desde 360 píxeles de ancho y con lector de pantalla.

#### Scenario: Detalle con teclado

- **WHEN** se usa solo el teclado
- **THEN** se alcanzan el mapa, su selector, las gráficas, los parciales y las descargas con el foco visible, y se puede salir de cada uno

#### Scenario: Detalle en el móvil

- **WHEN** se abre una ruta a 360 píxeles de ancho
- **THEN** no hay desplazamiento horizontal de la página

#### Scenario: Destacados sin color

- **WHEN** no se distinguen los colores
- **THEN** el parcial más rápido, el más lento, el inicio y el fin se reconocen por su icono o su texto
