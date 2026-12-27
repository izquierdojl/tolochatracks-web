# calculos-ruta Specification

## Purpose

Ofrece las cifras de cada ruta, tanto el resumen como los datos de parciales y gráficas, con los mismos resultados que la app TolochaTracks para los mismos datos.

## Requirements

### Requirement: Mismas cifras que la app

Para los mismos datos de una ruta, el sistema SHALL obtener las mismas cifras de resumen y de detalle que la versión de referencia de la app, salvo las que se omitan por superar el límite de parciales. Las cantidades enteras SHALL ser idénticas y las decimales, diferir como máximo en una parte entre mil millones.

#### Scenario: Comparación con la app

- **WHEN** se calculan las rutas ficticias de referencia de cada actividad, con pausas, puntos imprecisos, saltos, paradas y sin altitud o velocidad
- **THEN** todas las cifras coinciden con las obtenidas por el código de la app

#### Scenario: Todos los parciales

- **WHEN** se calculan los parciales de esas rutas con cada paso de distancia y de tiempo que ofrece la app
- **THEN** coinciden el número de tramos, sus cifras y cuáles son el más rápido y el más lento

### Requirement: Cifras de resumen

El sistema SHALL calcular de cada ruta la distancia, el tiempo activo y total, las velocidades media, media total, media en movimiento y máxima, el ritmo medio, el desnivel positivo y negativo, las altitudes mínima y máxima, y los puntos válidos.

#### Scenario: Puntos que no cuentan

- **WHEN** una ruta tiene puntos con una precisión peor que 40 metros o saltos que superan la velocidad máxima de su actividad
- **THEN** no influyen en las cifras

#### Scenario: Velocidad según la actividad

- **WHEN** los mismos puntos, a 20 km/h, se calculan como caminar y como bicicleta
- **THEN** los saltos se descartan al caminar y cuentan en bicicleta

#### Scenario: Pausas

- **WHEN** una persona se desplaza durante una pausa
- **THEN** ese desplazamiento no suma distancia

#### Scenario: Sin altitud

- **WHEN** los puntos no tienen altitud
- **THEN** las altitudes mínima y máxima quedan sin valor, y el desnivel es 0

#### Scenario: Sin movimiento

- **WHEN** la distancia calculada es 0
- **THEN** se devuelven las cifras sin error, y las medias que no se pueden calcular quedan sin valor o en 0, como en la app

### Requirement: Consulta de las cifras

La API SHALL devolver a la persona propietaria el resumen y el detalle de una ruta: parciales, distancia por minuto y series de distancia, velocidad y altitud. SHALL usar metros, segundos y metros por segundo.

#### Scenario: Cifras de una ruta

- **WHEN** se piden las cifras de una ruta propia sin indicar parciales
- **THEN** se recibe el resumen, el detalle y los parciales de 1 kilómetro

#### Scenario: Parciales elegidos

- **WHEN** se piden parciales de 5 minutos
- **THEN** se reciben con ese paso

#### Scenario: Paso no admitido

- **WHEN** se pide un paso que la app no ofrece
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y los pasos admitidos

#### Scenario: Resumen coherente

- **WHEN** se compara el resumen devuelto al importar con el de la consulta
- **THEN** la distancia y el tiempo activo son iguales

### Requirement: Rutas grandes

El sistema SHALL calcular cualquier ruta que admita la importación sin dejar de responder a otras personas durante más de 5 segundos.

#### Scenario: Archivo máximo

- **WHEN** se importa un archivo de 25 MB con un punto por segundo
- **THEN** se importa y el estado del servicio responde en menos de 5 segundos mientras tanto

#### Scenario: Puntos muy seguidos

- **WHEN** se importa una ruta de 200 000 puntos separados por 1 milisegundo
- **THEN** se procesa sin superar ese límite

### Requirement: Límite de parciales

La API SHALL omitir los parciales cuando el paso elegido genere más de 5.000, y la distancia por minuto cuando abarque más de 5.000 minutos. SHALL indicarlo y, para los parciales, SHALL proponer el menor paso del mismo modo que cabe, si existe.

#### Scenario: Paso demasiado pequeño

- **WHEN** se piden parciales de 100 metros de una ruta de 600 kilómetros
- **THEN** se reciben las demás cifras, ningún parcial y la propuesta de 200 metros

#### Scenario: En el límite

- **WHEN** el paso elegido genera exactamente 5.000 parciales
- **THEN** se reciben todos

#### Scenario: Ningún paso cabe

- **WHEN** ni el mayor paso del modo elegido cabe en el límite
- **THEN** se indica que se han omitido, sin proponer ninguno

#### Scenario: Demasiados minutos

- **WHEN** la actividad dura más de 5.000 minutos
- **THEN** se omite la distancia por minuto y se indica

#### Scenario: Archivo pequeño con muchos parciales

- **WHEN** se piden las cifras de una ruta de pocos puntos separados 89 días, con parciales de 100 metros
- **THEN** la respuesta ocupa menos de 1 MB y no genera los parciales omitidos

### Requirement: Posición de las muestras

La API SHALL indicar en cada muestra de las series de distancia, velocidad y altitud las coordenadas del punto del que procede.

#### Scenario: Coordenadas de una muestra

- **WHEN** se piden las cifras de una ruta con altitud
- **THEN** cada muestra incluye la latitud y la longitud de su punto, y sus valores no cambian
