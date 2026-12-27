# Spec Delta

## ADDED Requirements

### Requirement: Configuración del proxy

La configuración SHALL permitir indicar en qué proxies se confía y si se acepta el uso sin cifrar. Por defecto SHALL NOT confiar en ninguno ni aceptar conexiones sin cifrar desde otros equipos.

#### Scenario: Valores por defecto

- **WHEN** se instala con la configuración de ejemplo sin definir esas variables
- **THEN** no se confía en ningún proxy y se exige HTTPS desde otros equipos

#### Scenario: Valor no válido

- **WHEN** una de esas variables tiene un valor no admitido, incluido confiar en cualquier dirección
- **THEN** la aplicación termina con error y nombra la variable

## MODIFIED Requirements

### Requirement: Arranque con Docker Compose

El proyecto SHALL poder instalarse con `docker compose` a partir de un archivo de configuración de ejemplo, con la aplicación y MariaDB como servicios.

#### Scenario: Primera instalación

- **WHEN** una persona copia la configuración de ejemplo, define las contraseñas y el primer administrador, y levanta los servicios
- **THEN** la aplicación queda en estado saludable, la web y la API responden en el mismo puerto y el administrador puede entrar

#### Scenario: Falta una contraseña

- **WHEN** se levantan los servicios sin definir una contraseña obligatoria de la base de datos
- **THEN** no arranca ningún servicio y el mensaje nombra la variable que falta

#### Scenario: Falta el primer administrador

- **WHEN** se levantan los servicios sin cuentas y sin definir el primer administrador
- **THEN** la aplicación no queda en estado saludable y su registro nombra las variables que faltan

#### Scenario: Administrador retirado de la configuración

- **WHEN** ya hay cuentas y se borran de la configuración los datos del primer administrador
- **THEN** los servicios arrancan con normalidad

### Requirement: Guía de instalación

El proyecto SHALL documentar en español la instalación, el acceso por HTTPS con un proxy, la recuperación de un administrador, la actualización, la copia de seguridad, la restauración y la vuelta a una versión anterior.

#### Scenario: Copia y restauración

- **WHEN** se siguen los comandos documentados para copiar los datos y restaurarlos en una instalación vacía
- **THEN** la instalación restaurada contiene los mismos datos

#### Scenario: Recuperar un administrador

- **WHEN** se sigue el comando documentado para recuperar un administrador
- **THEN** se obtiene una contraseña temporal con la que puede entrar
