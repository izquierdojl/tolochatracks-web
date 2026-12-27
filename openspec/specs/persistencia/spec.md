# persistencia Specification

## Purpose
Asegura que los datos se guardan en MariaDB y que su esquema evoluciona de forma ordenada, reversible y sin arranques a medias.

## Requirements

### Requirement: Migraciones al arrancar

La aplicación SHALL aplicar en orden las migraciones pendientes antes de atender peticiones, y SHALL aplicar cada una una sola vez.

#### Scenario: Base de datos nueva

- **WHEN** la aplicación arranca con una base de datos vacía
- **THEN** aplica todas las migraciones en orden y después atiende peticiones

#### Scenario: Esquema al día

- **WHEN** la aplicación arranca sin migraciones pendientes
- **THEN** no modifica el esquema y atiende peticiones

#### Scenario: Arranques simultáneos

- **WHEN** dos procesos arrancan a la vez con migraciones pendientes
- **THEN** cada migración se aplica una sola vez

#### Scenario: Migración fallida

- **WHEN** una migración falla
- **THEN** la aplicación termina con error, indica qué migración falló y no atiende peticiones

#### Scenario: Parada durante una migración

- **WHEN** se solicita la parada mientras se aplica una migración y quedan otras pendientes
- **THEN** termina la que está en curso, no empieza la siguiente y el próximo arranque continúa por ella

### Requirement: Migraciones reversibles

Toda migración SHALL incluir su reversión, y el sistema SHALL permitir revertir la última aplicada mediante un comando que exige confirmación explícita.

#### Scenario: Ida y vuelta

- **WHEN** se aplican todas las migraciones, se revierten y se vuelven a aplicar
- **THEN** el esquema final es igual al obtenido la primera vez

#### Scenario: Reversión confirmada

- **WHEN** se ejecuta el comando de reversión con la confirmación
- **THEN** se revierte solo la última migración y se informa de su nombre

#### Scenario: Reversión sin confirmar

- **WHEN** se ejecuta el comando de reversión sin la confirmación
- **THEN** no se modifica nada y se explica cómo confirmarlo

#### Scenario: Nada que revertir

- **WHEN** se ejecuta el comando confirmado y no hay migraciones aplicadas
- **THEN** no se modifica nada y se informa de ello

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

### Requirement: Texto y fechas sin pérdida

La base de datos SHALL conservar cualquier carácter Unicode, y los instantes SHALL guardarse y leerse en UTC con precisión de milisegundos.

#### Scenario: Texto con acentos y emojis

- **WHEN** se guarda y se lee el texto «Peñarroya ⛰️🌲»
- **THEN** se obtiene exactamente el mismo texto

#### Scenario: Instante en UTC

- **WHEN** se guarda y se lee un instante con milisegundos y el servidor usa otra zona horaria
- **THEN** se obtiene el mismo instante
