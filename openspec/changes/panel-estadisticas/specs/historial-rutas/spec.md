# Spec Delta

## ADDED Requirements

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
