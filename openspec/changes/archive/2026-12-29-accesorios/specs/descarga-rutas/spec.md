# Spec Delta

## ADDED Requirements

### Requirement: Descargas sin accesorios

Las descargas en GPX y en JSON SHALL NOT incluir los accesorios de la ruta ni ninguno de sus datos.

#### Scenario: Descargar una ruta con accesorios

- **WHEN** se descarga en GPX y en JSON una ruta con accesorios
- **THEN** ninguno de los archivos contiene su modelo, su tipo, su descripción ni su precio

#### Scenario: Importar en otra cuenta una ruta con accesorios

- **WHEN** se importa en otra cuenta el JSON descargado de una ruta con accesorios
- **THEN** no se crea ningún accesorio, y la ruta solo recibe los que esa cuenta tenga por defecto
