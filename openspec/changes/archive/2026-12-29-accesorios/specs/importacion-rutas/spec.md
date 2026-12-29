# Spec Delta

## ADDED Requirements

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
