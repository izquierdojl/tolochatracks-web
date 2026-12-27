# despliegue Specification

## Purpose
Permite instalar y actualizar TolochaTracks en un servidor propio con Docker, con una configuración segura por defecto y sin perder datos.

## Requirements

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

### Requirement: Conservación de los datos

Los datos de MariaDB SHALL conservarse al reiniciar, recrear o actualizar los contenedores.

#### Scenario: Recrear los contenedores

- **WHEN** se eliminan los contenedores sin borrar el volumen y se vuelven a crear
- **THEN** los datos guardados siguen disponibles

### Requirement: Exposición mínima

La instalación por defecto SHALL publicar la aplicación solo en el propio equipo, SHALL NOT publicar el puerto de MariaDB y SHALL ejecutar la aplicación sin privilegios de administrador.

#### Scenario: Puertos publicados

- **WHEN** los servicios están en marcha con la configuración de ejemplo
- **THEN** solo es accesible el puerto de la aplicación y únicamente desde el propio equipo

#### Scenario: Usuario del proceso

- **WHEN** se consulta el usuario del proceso de la aplicación en su contenedor
- **THEN** no es el administrador

### Requirement: Configuración validada

La aplicación SHALL validar su configuración antes de arrancar y SHALL NOT mostrar valores secretos en mensajes ni registros.

#### Scenario: Configuración no válida

- **WHEN** una variable obligatoria falta o tiene un valor no válido
- **THEN** la aplicación termina con error y enumera los nombres de todas las variables afectadas

#### Scenario: Secretos protegidos

- **WHEN** la aplicación arranca o falla por configuración o por conexión
- **THEN** ni los mensajes ni los registros contienen contraseñas

### Requirement: Parada ordenada

La aplicación SHALL terminar las peticiones en curso y cerrar sus conexiones cuando Docker solicite la parada, en menos de 10 segundos.

#### Scenario: Parada con una petición en curso

- **WHEN** se detiene el contenedor mientras se atiende una petición breve
- **THEN** la petición recibe su respuesta y el proceso termina sin error

#### Scenario: Parada durante el arranque

- **WHEN** se detiene el contenedor mientras la aplicación espera a MariaDB
- **THEN** deja de esperar y termina sin error en menos de 10 segundos

### Requirement: Guía de instalación

El proyecto SHALL documentar en español la instalación, el acceso por HTTPS con un proxy, la recuperación de un administrador, la actualización, la copia de seguridad, la restauración y la vuelta a una versión anterior.

#### Scenario: Copia y restauración

- **WHEN** se siguen los comandos documentados para copiar los datos y restaurarlos en una instalación vacía
- **THEN** la instalación restaurada contiene los mismos datos

#### Scenario: Recuperar un administrador

- **WHEN** se sigue el comando documentado para recuperar un administrador
- **THEN** se obtiene una contraseña temporal con la que puede entrar

### Requirement: Configuración del proxy

La configuración SHALL permitir indicar en qué proxies se confía y si se acepta el uso sin cifrar. Por defecto SHALL NOT confiar en ninguno ni aceptar conexiones sin cifrar desde otros equipos.

#### Scenario: Valores por defecto

- **WHEN** se instala con la configuración de ejemplo sin definir esas variables
- **THEN** no se confía en ningún proxy y se exige HTTPS desde otros equipos

#### Scenario: Valor no válido

- **WHEN** una de esas variables tiene un valor no admitido, incluido confiar en cualquier dirección
- **THEN** la aplicación termina con error y nombra la variable
