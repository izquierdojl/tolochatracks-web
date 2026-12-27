# Spec Delta

## ADDED Requirements

### Requirement: Rutas de la papelera al importar

Si la ruta de un archivo coincide con una de la papelera de la cuenta y con ninguna del historial, la importación SHALL NOT crearla ni cambiar nada, y SHALL indicar que está en la papelera y que se puede restaurar.

#### Scenario: Importar una ruta borrada

- **WHEN** se importa el archivo de una ruta que está en la papelera
- **THEN** el resultado es «papelera», identifica la ruta y no cambia nada

#### Scenario: JSON de una ruta borrada que venía de un GPX

- **WHEN** se importa el JSON de una ruta que se importó desde GPX y está en la papelera
- **THEN** el resultado es «papelera» y no se reemplaza sola

#### Scenario: Coincide con una visible y otra borrada

- **WHEN** un GPX coincide con una ruta del historial y con otra de la papelera
- **THEN** el resultado es repetida e identifica la del historial

### Requirement: Restaurar con un archivo

El sistema SHALL restaurar una ruta de la papelera cuando se envíe de nuevo su archivo pidiéndolo de forma expresa. Si el archivo es un JSON y la ruta se importó desde GPX, SHALL además actualizarla con él y avisar; en los demás casos, SHALL ignorar el contenido del archivo.

#### Scenario: Restaurar tal como estaba

- **WHEN** se restaura con el mismo archivo con el que se importó
- **THEN** la ruta vuelve al historial con su identificador, sus datos y sus cifras, y el resultado es «restaurada»

#### Scenario: Restaurar y actualizar con el JSON

- **WHEN** se restaura con su JSON una ruta importada desde GPX, con notas, etiquetas y actividad corregida
- **THEN** vuelve con los puntos del JSON, conserva esos datos y el resultado avisa de la actualización

#### Scenario: GPX de una ruta importada desde JSON

- **WHEN** se restaura con un GPX una ruta importada desde JSON
- **THEN** vuelve tal como estaba, con los datos del JSON

#### Scenario: Restaurar solo la indicada

- **WHEN** el archivo contiene otras rutas además de la indicada
- **THEN** las demás no se importan ni se modifican

#### Scenario: Ya no está en la papelera

- **WHEN** la ruta indicada no está en la papelera, ha caducado o es de otra cuenta
- **THEN** se responde 404 con el código `NOT_FOUND` y no cambia nada

#### Scenario: El archivo no es el de la ruta

- **WHEN** ninguna ruta del archivo coincide con la indicada
- **THEN** se responde 409 con el código `ROUTE_MISMATCH` y no cambia nada

#### Scenario: Reemplazar y restaurar a la vez

- **WHEN** una petición pide reemplazar una ruta y restaurar otra
- **THEN** se responde 400 con el código `VALIDATION_ERROR` y no cambia nada

### Requirement: Datos personales del JSON

La importación SHALL recuperar de un JSON el nombre, las notas y las etiquetas que incluya. Si no cumplen los límites, SHALL recortarlos u omitirlos sin rechazar la ruta.

#### Scenario: JSON con datos personales

- **WHEN** se importa en otra cuenta un JSON con nombre, notas y etiquetas
- **THEN** la ruta los tiene, y se crean las etiquetas que esa cuenta no tenía

#### Scenario: Datos fuera de los límites

- **WHEN** el JSON trae unas notas de 6.000 caracteres, 25 etiquetas válidas, una con coma y un nombre que no es un texto
- **THEN** la ruta se importa sin nombre, con las notas recortadas a 5.000 caracteres y las 20 primeras etiquetas válidas

#### Scenario: JSON de la app sin datos personales

- **WHEN** se importa un JSON exportado por la app, que no lleva esos datos
- **THEN** la ruta queda sin nombre, sin notas y sin etiquetas

#### Scenario: Repetida con otros datos

- **WHEN** se importa un JSON repetido con otro nombre, otras notas u otras etiquetas
- **THEN** el resultado es repetida y la ruta guardada no cambia

## MODIFIED Requirements

### Requirement: Importar un archivo

La API SHALL importar en la cuenta de la sesión un archivo JSON de TolochaTracks o GPX por petición, y SHALL devolver un resultado por cada ruta que contenga: importada, reemplazada, repetida, en la papelera, restaurada o rechazada. El formato SHALL reconocerse por el contenido.

#### Scenario: JSON de la app

- **WHEN** se envía un JSON exportado por la app con una ruta terminada
- **THEN** la ruta queda guardada en la cuenta y la respuesta la da por importada, con su identificador, inicio, actividad, distancia y tiempo activo

#### Scenario: GPX de la app

- **WHEN** se envía un GPX exportado por la app
- **THEN** la ruta queda guardada con la actividad que indica el archivo

#### Scenario: Formato por contenido

- **WHEN** se envía un GPX declarando otro tipo de contenido
- **THEN** se importa como GPX

#### Scenario: Varios tracks

- **WHEN** se envía un GPX con un track válido y otro sin fechas
- **THEN** el primero se importa, el segundo se rechaza y la respuesta incluye ambos resultados en el orden del archivo

### Requirement: Reemplazar una ruta

El sistema SHALL reemplazar una ruta repetida cuando se pida de forma expresa, conservando su identificador, su nombre y los demás datos que añada la persona. Los puntos, las cifras y el original SHALL ser los del archivo nuevo, y también la actividad, salvo que la persona la haya corregido. Los datos personales del archivo SHALL usarse solo si la ruta no los tiene.

#### Scenario: Reemplazo solicitado

- **WHEN** se envía de nuevo el archivo indicando la ruta repetida que se quiere reemplazar
- **THEN** la ruta mantiene su identificador y su nombre, y sus cifras son las del archivo nuevo

#### Scenario: Solo la ruta indicada

- **WHEN** el archivo contiene otras rutas además de la indicada
- **THEN** las demás no se importan ni se modifican

#### Scenario: Original anterior

- **WHEN** ninguna ruta usa ya el archivo original anterior
- **THEN** se elimina

#### Scenario: Original compartido

- **WHEN** se reemplaza una de las rutas de un GPX con varios tracks
- **THEN** el original se conserva para las demás

#### Scenario: El archivo no coincide

- **WHEN** ninguna ruta del archivo es la indicada, o se intenta reemplazar con un GPX una importada desde JSON
- **THEN** se responde 409 con el código `ROUTE_MISMATCH` y no cambia nada

#### Scenario: Actividad corregida

- **WHEN** se reemplaza, a petición o por la prioridad del JSON, una ruta cuya actividad se corrigió a «senderismo» con un archivo que indica «caminar»
- **THEN** la ruta sigue en «senderismo», y sus cifras son las de los puntos nuevos con esa actividad

#### Scenario: Actividad sin corregir

- **WHEN** se reemplaza una ruta cuya actividad no se ha corregido
- **THEN** toma la actividad del archivo nuevo

#### Scenario: Datos personales al reemplazar

- **WHEN** se reemplaza una ruta con notas y sin etiquetas por un JSON que trae otras notas y dos etiquetas
- **THEN** conserva sus notas y toma las dos etiquetas
