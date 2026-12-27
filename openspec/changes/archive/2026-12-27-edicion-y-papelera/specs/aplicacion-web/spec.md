# Spec Delta

## ADDED Requirements

### Requirement: Restaurar desde la importación

La web SHALL permitir restaurar cada ruta que la importación encuentre en la papelera, sin volver a elegir el archivo mientras siga abierta la página.

#### Scenario: Restaurar una de la papelera

- **WHEN** se pulsa «Restaurar» en una ruta que está en la papelera
- **THEN** su resultado pasa a restaurada, con sus cifras y un enlace al detalle, sin cambiar los demás

#### Scenario: Aviso de la actualización

- **WHEN** la ruta restaurada se actualiza con el JSON
- **THEN** el resultado lo indica

#### Scenario: Fallo al restaurar

- **WHEN** la ruta ya no está en la papelera al pulsar «Restaurar»
- **THEN** se ve el motivo en ese resultado y los demás no cambian

## MODIFIED Requirements

### Requirement: Resultado de la importación

La web SHALL mostrar para cada ruta si se ha importado, reemplazado, omitido por repetida, encontrado en la papelera, restaurado o rechazado, con el motivo y los avisos. De las importadas, reemplazadas y restauradas SHALL mostrar fecha, actividad, distancia y tiempo activo.

#### Scenario: Ruta importada

- **WHEN** termina la subida de un archivo válido
- **THEN** se ven la fecha en la zona horaria de la cuenta, la actividad, la distancia y el tiempo activo, con el mismo formato que la app

#### Scenario: Ruta rechazada

- **WHEN** un archivo o una ruta se rechaza
- **THEN** se ve el motivo en español junto al nombre del archivo

#### Scenario: Reemplazo automático

- **WHEN** un JSON reemplaza a la ruta importada desde GPX
- **THEN** el resultado lo indica

#### Scenario: Resumen final

- **WHEN** terminan todos los archivos
- **THEN** se anuncia cuántas rutas se han importado, reemplazado, omitido y rechazado y, si las hay, cuántas están en la papelera y cuántas se han restaurado

#### Scenario: Ruta en la papelera

- **WHEN** la ruta de un archivo está en la papelera
- **THEN** el resultado lo indica, ofrece «Restaurar» y no enlaza con el detalle

### Requirement: Acceso al historial y al detalle

La web SHALL mostrar en la navegación el enlace «Rutas» a quien tenga la sesión iniciada, y SHALL enlazar con su detalle cada ruta importada, reemplazada, restaurada o repetida en el resultado de una importación. Desde el historial SHALL enlazar con las páginas de etiquetas y de la papelera.

#### Scenario: Enlace «Rutas»

- **WHEN** se compara la navegación con y sin sesión
- **THEN** «Rutas» aparece solo con la sesión iniciada

#### Scenario: De la importación al detalle

- **WHEN** termina la importación de una ruta nueva o repetida
- **THEN** su resultado incluye un enlace que abre el detalle

#### Scenario: Del historial a etiquetas y papelera

- **WHEN** se abre el historial, también sin rutas
- **THEN** hay enlaces a «Etiquetas» y «Papelera», y ambas páginas enlazan con el historial
