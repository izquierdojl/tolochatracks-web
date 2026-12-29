# importacion-rutas Specification

## Purpose

Permite a cada persona archivar en su cuenta las rutas GPS de la app TolochaTracks y de otros programas, sin perder datos, sin duplicados y sin que nadie más acceda a ellas.

## Requirements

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

### Requirement: Archivos no legibles

La API SHALL rechazar completo, sin guardar nada, el archivo que no pueda leer, con un error que indique el motivo en español.

#### Scenario: Demasiado grande

- **WHEN** se envía un archivo de más de 25 MB
- **THEN** se responde 413 con el código `PAYLOAD_TOO_LARGE`

#### Scenario: Formato no admitido

- **WHEN** el contenido no es un JSON de ruta ni un GPX, o está vacío
- **THEN** se responde 422 con el código `UNSUPPORTED_FILE`

#### Scenario: Archivo dañado

- **WHEN** el JSON o el GPX está cortado o mal formado
- **THEN** se responde 422 con el código `UNREADABLE_FILE`

#### Scenario: Entidades en el XML

- **WHEN** un GPX declara entidades propias o que apuntan a otros archivos y las usa
- **THEN** se rechaza como dañado, sin expandirlas ni leer esos archivos

#### Scenario: GPX sin tracks

- **WHEN** un GPX solo contiene puntos de interés o rutas planificadas
- **THEN** se responde 422 con el código `NO_TRACKS`

### Requirement: Rutas no válidas

La importación SHALL rechazar una ruta, con su motivo, cuando no esté terminada, sea de un formato posterior al 3, no tenga identificador o inicio válidos, no tenga fechas, tenga menos de 2 puntos válidos o abarque más de 90 días.

#### Scenario: Ruta sin finalizar

- **WHEN** se importa un JSON sin hora de fin
- **THEN** se rechaza e indica que la ruta no está terminada

#### Scenario: Formato posterior

- **WHEN** se importa un JSON de formato 4
- **THEN** se rechaza e indica que hay que actualizar TolochaTracks-web

#### Scenario: Sin identificador o inicio

- **WHEN** se importa un JSON de ruta sin identificador o sin una hora de inicio válida
- **THEN** se rechaza e indica qué falta

#### Scenario: GPX sin fechas

- **WHEN** ningún punto de un track tiene hora
- **THEN** se rechaza e indica que no tiene fechas

#### Scenario: Puntos insuficientes

- **WHEN** una ruta tiene un solo punto con hora y coordenadas válidas
- **THEN** se rechaza e indica el mínimo de 2 puntos

#### Scenario: Duración imposible

- **WHEN** entre el instante más antiguo y el más reciente de una ruta hay más de 90 días
- **THEN** se rechaza e indica el motivo

### Requirement: Conservación de los datos importados

La importación SHALL guardar todos los puntos con hora y coordenadas válidas, ordenados por hora, con los datos que traigan, y el archivo original exacto. SHALL NOT aplicar los filtros de calidad al guardar.

#### Scenario: Puntos de mala calidad

- **WHEN** se importa una ruta con puntos imprecisos o con saltos imposibles
- **THEN** esos puntos se guardan aunque no cuenten en las cifras

#### Scenario: Puntos descartados

- **WHEN** algunos puntos no tienen hora o sus coordenadas no son válidas
- **THEN** la ruta se importa sin ellos y el resultado avisa de cuántos se han descartado

#### Scenario: Distancia cero

- **WHEN** una ruta tiene 2 puntos válidos pero los filtros dejan su distancia en 0
- **THEN** se importa

#### Scenario: Original intacto

- **WHEN** se recupera el archivo original guardado de una ruta
- **THEN** es idéntico, byte a byte, al enviado, también si ocupa 25 MB y no se puede comprimir

#### Scenario: Fallo al guardar

- **WHEN** se produce un error mientras se guarda un archivo
- **THEN** no queda guardada ninguna parte de él

### Requirement: Pausas

La importación SHALL separar en tramos los puntos anteriores y posteriores a una pausa. El tiempo activo SHALL ser el que declara el JSON o, en GPX, la suma de lo que dura cada tramo.

#### Scenario: Pausas en un GPX

- **WHEN** un track cambia de segmento o tiene un hueco de más de 60 segundos
- **THEN** ahí empieza un tramo nuevo y la pausa no suma tiempo activo

#### Scenario: Hueco de 60 segundos

- **WHEN** entre dos puntos seguidos de un segmento hay exactamente 60 segundos
- **THEN** siguen en el mismo tramo

#### Scenario: JSON de formato 3

- **WHEN** se importa un JSON de formato 3
- **THEN** se respetan los tramos y el tiempo activo que declara

#### Scenario: JSON de formato anterior

- **WHEN** se importa un JSON de formato 2 o sin formato
- **THEN** los tramos se deducen de los huecos de más de 60 segundos

### Requirement: Actividad y nombre

La importación SHALL deducir la actividad del archivo entre correr, caminar, senderismo, bicicleta y otras, y SHALL usar «otras» si no la reconoce. SHALL tomar el nombre del track en los GPX que no son de la app.

#### Scenario: Actividad reconocida

- **WHEN** un GPX indica el tipo `trail_running`
- **THEN** la ruta queda como correr

#### Scenario: Actividad desconocida

- **WHEN** un archivo no indica actividad o indica una desconocida
- **THEN** la ruta queda como «otras»

#### Scenario: Nombre del track

- **WHEN** un GPX de otro programa tiene un track con nombre
- **THEN** la ruta conserva ese nombre

#### Scenario: Nombre automático de la app

- **WHEN** el GPX procede de TolochaTracks
- **THEN** la ruta queda sin nombre propio

### Requirement: Rutas repetidas

La importación SHALL omitir las rutas que ya estén en la misma cuenta e identificar la existente. Dos JSON son la misma ruta si comparten identificador. Si interviene un GPX, lo son cuando su primer y su último punto coinciden con un margen de 1 segundo y 10 metros.

#### Scenario: Mismo JSON

- **WHEN** se importa un JSON con el identificador de una ruta ya importada desde JSON
- **THEN** el resultado es repetida, indica la ruta existente, permite reemplazarla y no cambia nada

#### Scenario: Mismo GPX

- **WHEN** se importa un GPX cuyos extremos coinciden, dentro del margen, con los de una ruta importada desde GPX
- **THEN** el resultado es repetida y permite reemplazarla

#### Scenario: Fuera del margen

- **WHEN** el primer o el último punto difiere en más de 1 segundo o en más de 10 metros
- **THEN** se importa como ruta nueva

#### Scenario: GPX después del JSON

- **WHEN** se importa un GPX que coincide con una ruta importada desde JSON
- **THEN** el resultado es repetida, sin opción de reemplazar

#### Scenario: Repetida dentro del archivo

- **WHEN** un GPX contiene dos veces el mismo track
- **THEN** el primero se importa y el segundo es repetida

#### Scenario: Subidas simultáneas

- **WHEN** se envía dos veces a la vez el mismo archivo a la misma cuenta
- **THEN** solo se crea una ruta y la otra respuesta es repetida

#### Scenario: Misma ruta en otra cuenta

- **WHEN** dos personas importan el mismo archivo
- **THEN** cada una tiene su ruta y ningún resultado revela la de la otra

### Requirement: Prioridad del JSON

Al importar un JSON que coincide con una ruta importada desde GPX, el sistema SHALL reemplazarla sin pedir confirmación y SHALL avisar de ello.

#### Scenario: JSON después del GPX

- **WHEN** se importa el JSON de una ruta ya importada desde GPX
- **THEN** queda una sola ruta, con los datos y las cifras del JSON, y el resultado es reemplazada con un aviso

#### Scenario: El orden no influye

- **WHEN** se importan el JSON y el GPX de una ruta en cualquier orden
- **THEN** la ruta guardada es la del JSON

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

### Requirement: Privacidad de las rutas

Las rutas SHALL ser accesibles solo para la cuenta que las importó. Una ruta ajena SHALL responder igual que una inexistente. Los registros SHALL NOT contener coordenadas, nombres de rutas ni contenido de archivos.

#### Scenario: Consultar una ruta ajena

- **WHEN** una persona, aunque sea administradora, pide las cifras de una ruta de otra cuenta
- **THEN** recibe 404 con el código `NOT_FOUND`, igual que si no existiera

#### Scenario: Reemplazar una ruta ajena

- **WHEN** una persona indica para reemplazar una ruta de otra cuenta
- **THEN** recibe 404 y la ruta no cambia

#### Scenario: Eliminar la cuenta

- **WHEN** se elimina una cuenta con rutas
- **THEN** se borran sus rutas, sus puntos y sus archivos originales

#### Scenario: Desactivar la cuenta

- **WHEN** se desactiva una cuenta y se vuelve a activar
- **THEN** conserva sus rutas

#### Scenario: Registros de una importación

- **WHEN** se importan archivos correctos, dañados y repetidos
- **THEN** los registros no contienen coordenadas, nombres de rutas ni fragmentos de los archivos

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

### Requirement: Accesorios al importar

Una ruta importada como nueva SHALL recibir los accesorios por defecto de su actividad, sea cual sea el programa que la envía y sin que la petición tenga que indicarlos. Reemplazar o restaurar una ruta, también con otra actividad, SHALL conservar los accesorios que tenía, sin añadir ni quitar ninguno.

#### Scenario: Importar desde la app con accesorios por defecto

- **WHEN** la app envía una ruta de senderismo, con la petición que ya usa, y hay unos bastones por defecto para senderismo
- **THEN** la ruta queda con los bastones, y la respuesta tiene la misma forma que antes

#### Scenario: Varias rutas en un archivo

- **WHEN** se importa un GPX con una ruta de correr y otra de bicicleta
- **THEN** cada una recibe los accesorios por defecto de su actividad

#### Scenario: Reemplazar conserva los accesorios

- **WHEN** se reemplaza, a petición o por la prioridad del JSON, una ruta a la que se quitó el accesorio por defecto y se puso otro
- **THEN** conserva solo el que se puso

#### Scenario: Reemplazar con otra actividad

- **WHEN** se reemplaza una ruta de correr con un archivo que indica caminar
- **THEN** cambia la actividad y conserva los accesorios que tenía

#### Scenario: Restaurar con un archivo y accesorios

- **WHEN** se restaura con su JSON una ruta importada desde GPX que tenía un accesorio
- **THEN** vuelve con ese accesorio y sin ningún otro

#### Scenario: Repetida con accesorios por defecto

- **WHEN** se importa una ruta repetida después de marcar un accesorio por defecto
- **THEN** la ruta guardada no lo recibe
