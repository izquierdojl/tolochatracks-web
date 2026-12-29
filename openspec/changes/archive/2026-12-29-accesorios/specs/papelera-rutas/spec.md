# Spec Delta

## MODIFIED Requirements

### Requirement: Enviar a la papelera

La API SHALL permitir enviar a la papelera un lote de 1 a 100 rutas propias. El lote SHALL aplicarse entero o no aplicarse. Cada ruta SHALL conservar sus puntos, su archivo original, su nombre, sus notas, sus etiquetas, sus accesorios y su actividad.

#### Scenario: Enviar varias rutas

- **WHEN** se envían tres rutas a la papelera
- **THEN** las tres aparecen en ella, con la fecha en que se borraron y la fecha en que caducan, 30 días después

#### Scenario: Ruta no disponible al borrar

- **WHEN** una de las rutas no existe, es de otra cuenta o ya está en la papelera
- **THEN** se responde 409 con el código `ROUTES_UNAVAILABLE`, sin indicar cuál, y no cambia ninguna

#### Scenario: Accesorios de una ruta restaurada

- **WHEN** se envía a la papelera una ruta con dos accesorios, uno de ellos se elimina y se restaura la ruta
- **THEN** vuelve con el accesorio que queda, y con la misma indicación de si era automático
