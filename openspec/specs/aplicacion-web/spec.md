# aplicacion-web Specification

## Purpose
Define la estructura visual de TolochaTracks en el navegador: identidad, tema, adaptación a pantallas, accesibilidad y estados generales.

## Requirements

### Requirement: Identidad de Tolocha

La web SHALL presentarse en español con el nombre TolochaTracks, un emblema propio y una paleta inspirada en los pinos y montes de la sierra de Tolocha.

#### Scenario: Página de inicio

- **WHEN** una persona abre la web
- **THEN** ve el nombre, el emblema, la ilustración de la sierra y una breve presentación en español

#### Scenario: Sin recursos de terceros

- **WHEN** se carga la página de inicio
- **THEN** el navegador no pide fuentes, imágenes ni programas a otros dominios

### Requirement: Tema claro y oscuro

La web SHALL ofrecer los temas claro, oscuro y del sistema, y SHALL recordar la elección en ese navegador.

#### Scenario: Primera visita

- **WHEN** una persona entra sin haber elegido tema
- **THEN** la web usa el tema de su sistema

#### Scenario: Cambiar de tema

- **WHEN** elige otro tema
- **THEN** la web cambia sin recargar y conserva la elección en la siguiente visita

#### Scenario: Almacenamiento no disponible

- **WHEN** el navegador impide guardar la preferencia
- **THEN** la web aplica el tema elegido durante la visita sin mostrar un error

### Requirement: Adaptación a la pantalla

La web SHALL ser utilizable desde 360 píxeles de ancho sin desplazamiento horizontal de la página.

#### Scenario: Pantalla de móvil

- **WHEN** la web se abre con 360 píxeles de ancho
- **THEN** la navegación y el contenido son accesibles sin desplazamiento horizontal

#### Scenario: Pantalla de escritorio

- **WHEN** la web se abre con 1280 píxeles de ancho
- **THEN** el contenido aprovecha el ancho sin perder la navegación

### Requirement: Accesibilidad básica

La web SHALL poder manejarse con teclado, SHALL mostrar el foco y SHALL mantener un contraste mínimo de 4,5:1 en el texto normal de ambos temas.

#### Scenario: Uso con teclado

- **WHEN** una persona recorre la página con el tabulador
- **THEN** alcanza todos los controles con el foco visible y puede saltar al contenido principal

#### Scenario: Contraste

- **WHEN** se miden los colores de texto y fondo de cada tema
- **THEN** todas las combinaciones de texto normal alcanzan 4,5:1

### Requirement: Navegación por direcciones

La web SHALL permitir abrir y recargar cualquiera de sus direcciones, y SHALL mostrar una página propia cuando la dirección no exista.

#### Scenario: Recargar una página

- **WHEN** una persona recarga una dirección interna de la web
- **THEN** vuelve a ver la misma página

#### Scenario: Página inexistente

- **WHEN** abre una dirección desconocida
- **THEN** ve un aviso en español con un enlace al inicio

### Requirement: Servicio no disponible

La web SHALL avisar cuando no pueda comunicarse con la API o cuando el servicio esté degradado, y SHALL permitir reintentar.

#### Scenario: API sin respuesta

- **WHEN** la API no responde
- **THEN** la web muestra un aviso en español con la opción «Reintentar» y mantiene su estructura visible

#### Scenario: Recuperación

- **WHEN** la API vuelve a responder y la persona pulsa «Reintentar»
- **THEN** el aviso desaparece sin recargar la página
