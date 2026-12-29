# Spec Delta

## ADDED Requirements

### Requirement: Enlace a los accesorios

La web SHALL mostrar en la navegación el enlace «Accesorios» a quien tenga la sesión iniciada. Las páginas de accesorios SHALL ser privadas.

#### Scenario: Enlace «Accesorios»

- **WHEN** se compara la navegación con y sin sesión, también a 360 píxeles de ancho
- **THEN** «Accesorios» aparece solo con la sesión iniciada, y no hay desplazamiento horizontal

#### Scenario: Accesorios sin sesión

- **WHEN** se abre sin sesión la dirección de un accesorio y se entra
- **THEN** se ve la ficha pedida
