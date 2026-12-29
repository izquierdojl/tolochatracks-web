# Spec Delta

## MODIFIED Requirements

### Requirement: Listado de rutas

La API SHALL devolver las rutas de la cuenta de la sesión, de la más reciente a la más antigua y por páginas de 25. De cada una SHALL indicar identificador, nombre, actividad, inicio, distancia, tiempo activo, velocidad media total, desnivel positivo, miniatura, etiquetas y accesorios. SHALL NOT incluir las rutas de la papelera.

#### Scenario: Páginas

- **WHEN** una cuenta tiene 60 rutas, dos de ellas con el mismo inicio, y se piden todas las páginas
- **THEN** se reciben 25, 25 y 10 rutas en orden, sin repetir ni omitir ninguna

#### Scenario: Importar entre dos páginas

- **WHEN** se importa una ruta más reciente después de pedir la primera página
- **THEN** la segunda continúa donde acabó la primera

#### Scenario: Cuenta sin rutas

- **WHEN** la cuenta no tiene rutas
- **THEN** se recibe una lista vacía con los totales a 0

#### Scenario: Página no válida

- **WHEN** se pide una página con una referencia que la API no ha dado
- **THEN** se responde 400 con el código `VALIDATION_ERROR`

#### Scenario: Etiquetas en el listado

- **WHEN** una ruta tiene dos etiquetas y otra ninguna
- **THEN** la primera las incluye por orden alfabético y la segunda, una lista vacía

#### Scenario: Accesorios en el listado

- **WHEN** una ruta tiene dos accesorios y otra ninguno
- **THEN** la primera los incluye por orden alfabético del modelo y la segunda, una lista vacía
