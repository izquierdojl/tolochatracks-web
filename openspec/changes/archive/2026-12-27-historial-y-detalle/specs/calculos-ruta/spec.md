# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Mismas cifras que la app

Para los mismos datos de una ruta, el sistema SHALL obtener las mismas cifras de resumen y de detalle que la versión de referencia de la app, salvo las que se omitan por superar el límite de parciales. Las cantidades enteras SHALL ser idénticas y las decimales, diferir como máximo en una parte entre mil millones.

#### Scenario: Comparación con la app

- **WHEN** se calculan las rutas ficticias de referencia de cada actividad, con pausas, puntos imprecisos, saltos, paradas y sin altitud o velocidad
- **THEN** todas las cifras coinciden con las obtenidas por el código de la app

#### Scenario: Todos los parciales

- **WHEN** se calculan los parciales de esas rutas con cada paso de distancia y de tiempo que ofrece la app
- **THEN** coinciden el número de tramos, sus cifras y cuáles son el más rápido y el más lento
