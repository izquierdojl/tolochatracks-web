# Spec Delta

## MODIFIED Requirements

### Requirement: Espera a la base de datos

La aplicación SHALL esperar a que MariaDB esté disponible durante el arranque, con un límite de 60 segundos, y SHALL indicar en el registro el motivo por el que no puede conectar.

#### Scenario: MariaDB tarda en arrancar

- **WHEN** MariaDB empieza a responder antes de 60 segundos
- **THEN** la aplicación continúa el arranque sin intervención

#### Scenario: MariaDB no responde

- **WHEN** pasan 60 segundos sin conexión
- **THEN** la aplicación termina con un error que indica el servidor y el puerto, sin mostrar la contraseña

#### Scenario: MariaDB rechaza la conexión

- **WHEN** MariaDB responde pero rechaza el usuario, la contraseña o la base de datos
- **THEN** el registro y el error final indican ese motivo en español, sin mostrar la contraseña
