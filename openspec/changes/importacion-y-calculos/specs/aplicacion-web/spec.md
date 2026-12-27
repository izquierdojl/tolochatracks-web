# Spec Delta

## ADDED Requirements

### Requirement: Página de importación

La web SHALL ofrecer a quien tenga la sesión iniciada una página para elegir y subir hasta 100 archivos JSON o GPX de hasta 25 MB, con un enlace en la navegación.

#### Scenario: Subir varios archivos

- **WHEN** una persona elige varios archivos
- **THEN** se suben uno a uno, se ve cuántos van y cada archivo muestra su resultado en cuanto termina

#### Scenario: Demasiados archivos

- **WHEN** elige más de 100 archivos
- **THEN** no se sube ninguno y se le indica el máximo

#### Scenario: Archivo demasiado grande

- **WHEN** uno de los archivos elegidos supera 25 MB
- **THEN** ese archivo se muestra como rechazado sin subirlo y los demás continúan

#### Scenario: Sin archivos todavía

- **WHEN** abre la página
- **THEN** se explica qué archivos se admiten y sus límites

#### Scenario: Enlace en la navegación

- **WHEN** se compara la navegación con y sin sesión
- **THEN** «Importar» aparece solo con la sesión iniciada

### Requirement: Resultado de la importación

La web SHALL mostrar para cada ruta si se ha importado, reemplazado, omitido por repetida o rechazado, con el motivo y los avisos. De las importadas y reemplazadas SHALL mostrar fecha, actividad, distancia y tiempo activo.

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
- **THEN** se anuncia cuántas rutas se han importado, reemplazado, omitido y rechazado

### Requirement: Reemplazar desde la web

La web SHALL permitir reemplazar cada ruta repetida que lo admita, sin volver a elegir el archivo mientras siga abierta la página.

#### Scenario: Reemplazar una repetida

- **WHEN** la persona pulsa «Reemplazar» en una ruta repetida
- **THEN** su resultado pasa a reemplazada y muestra las cifras nuevas, sin cambiar los demás

#### Scenario: No reemplazable

- **WHEN** un GPX coincide con una ruta importada desde JSON
- **THEN** se explica que ya está en su mejor versión y no se ofrece reemplazar

### Requirement: Interrupciones de la subida

La web SHALL seguir con los demás archivos si uno falla por la conexión, SHALL permitir reintentarlo y SHALL avisar antes de cerrar la página con archivos pendientes.

#### Scenario: Fallo de conexión

- **WHEN** falla la conexión al subir un archivo
- **THEN** ese archivo muestra el error y «Reintentar», y los siguientes continúan

#### Scenario: Reintento tras guardar

- **WHEN** la conexión falló después de que el servidor guardara la ruta y se reintenta
- **THEN** el resultado es repetida y no hay duplicados

#### Scenario: Sesión caducada durante la subida

- **WHEN** la sesión deja de ser válida a mitad de la subida
- **THEN** no se envían más archivos y se pide entrar de nuevo

#### Scenario: Cerrar durante la subida

- **WHEN** se intenta cerrar o recargar la página con archivos pendientes
- **THEN** el navegador pide confirmación

#### Scenario: Límite del proxy

- **WHEN** un proxy rechaza el archivo por su tamaño antes de llegar a la aplicación
- **THEN** la web indica que el servidor no admite archivos tan grandes

### Requirement: Importación accesible

La página de importación SHALL poder usarse con teclado, desde 360 píxeles de ancho y con lector de pantalla.

#### Scenario: Importar con teclado

- **WHEN** se usa solo el teclado
- **THEN** se pueden elegir archivos, reemplazar y reintentar con el foco siempre visible

#### Scenario: Importar en el móvil

- **WHEN** se muestran resultados con nombres de archivo largos a 360 píxeles de ancho
- **THEN** no hay desplazamiento horizontal de la página
