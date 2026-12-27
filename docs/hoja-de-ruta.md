# Hoja de ruta

Seguimiento de lo que queda por hacer y de las decisiones que lo condicionan. Actualízalo al archivar un cambio o al tomar una decisión nueva.

- **Las specs mandan:** lo ya construido se describe en `openspec/specs/`, no aquí.
- **Decisiones de producto iniciales:** están completas en la [propuesta de `base-proyecto-y-ci`](../openspec/changes/archive/2026-12-27-base-proyecto-y-ci/proposal.md). Aquí solo se resumen.

Última revisión: 27/12/2026.

## Cambios planeados

| Orden | Cambio | Contenido | Estado |
|---|---|---|---|
| 1 | `base-proyecto-y-ci` | Estructura, API y web mínimas, MariaDB, Docker y CI | Archivado el 27/12/2026 |
| 2 | `cuentas-y-acceso` | Cuentas, sesiones y preferencias | Archivado el 27/12/2026 |
| 3 | `importacion-y-calculos` | Importar JSON y GPX, y calcular las cifras | Archivado el 27/12/2026 |
| 4 | `historial-y-detalle` | Consultar y descargar rutas | Archivado el 27/12/2026 |
| 5 | `edicion-y-papelera` | Editar, etiquetar, borrar y restaurar rutas | Archivado el 27/12/2026 |
| 6 | `panel-estadisticas` | Evolución, reparto y récords | Explorado; falta la propuesta |

### 2. `cuentas-y-acceso`

Archivado el 27/12/2026. Las specs vigentes describen lo construido.

- [x] Crear el primer administrador desde la configuración de Docker.
- [x] Iniciar y cerrar sesión, con límite de intentos fallidos.
- [x] Que el administrador cree, desactive y elimine cuentas. No ve rutas ajenas y siempre queda un administrador activo.
- [x] Obligar a cambiar la contraseña temporal al entrar.
- [x] Guardar por cuenta la zona horaria (`Europe/Madrid` por defecto). El tema sigue en el navegador, por decisión de producto.
- [x] Resolver las mejoras técnicas 1 y 2 de este documento.

### 3. `importacion-y-calculos`

Archivado el 27/12/2026. Las specs vigentes describen lo construido.

- [x] Importar JSON de TolochaTracks y GPX: hasta 25 MB por archivo y 100 archivos por subida.
- [x] Rechazar o avisar de lo no válido: GPX sin fechas, rutas sin finalizar y formatos posteriores al 3.
- [x] Detectar rutas repetidas, con opción de reemplazar. El JSON tiene prioridad sobre el GPX.
- [x] Guardar todos los puntos y el archivo original comprimido.
- [x] Portar los cálculos de la app y compararlos con rutas ficticias calculadas por el código Dart. **Es el mayor riesgo del proyecto.**

### 4. `historial-y-detalle`

Archivado el 27/12/2026. Las specs vigentes describen lo construido.

- [x] Historial en lista y calendario mensual, con filtros por actividad y fechas, y totales.
- [x] Detalle con mapa, cifras, gráficas y parciales, como mínimo lo que muestra la app. Al recorrer una gráfica se señala su punto en el mapa.
- [x] Descargar GPX, JSON y el archivo original.
- [x] Límite de 5.000 parciales y de minutos en la distancia por minuto (mejora técnica 7).

### 5. `edicion-y-papelera`

Archivado el 27/12/2026. Las specs vigentes describen lo construido.

- [x] Editar actividad, nombre, notas y etiquetas. Cambiar la actividad recalcula las cifras.
- [x] Buscar por texto y filtrar por etiqueta.
- [x] Papelera de 30 días con restauración, borrado definitivo y purga automática.
- [x] Actividad corregida al reemplazar: se conserva la corregida a mano.
- [x] Restaurar desde la importación: una ruta de la papelera vuelve con sus datos, y un JSON sobre un GPX la actualiza.
- [x] Original compartido con la papelera: se conserva mientras lo use alguna ruta, también si está en la papelera.

### 6. `panel-estadisticas`

- [ ] Evolución por semana, mes y año.
- [ ] Vista anual del calendario.
- [ ] Reparto por actividad y filtro por etiqueta.
- [ ] Récords de distancia, tiempo activo y desnivel positivo.

Explorado el 27/12/2026; falta escribir la propuesta. Decisiones acordadas:

**Contenido**
- **Cifras:** rutas, distancia, tiempo activo, desnivel positivo y media. La gráfica muestra una cada vez y empieza por la distancia.
- **Media:** distancia sumada entre tiempo activo sumado, no la media de las medias. En min/km para correr, caminar y senderismo; en km/h para bicicleta y otras.
- **Media con «Todas»:** no está disponible en la gráfica, que pasa a distancia. El reparto la muestra siempre por actividad.
- **Periodos:** una semana o un mes por días, o un año por meses, con flechas para ir al anterior y al siguiente. Los totales y el reparto son del mismo periodo.
- **Récords:** históricos; no dependen del periodo, pero sí de los filtros. Cada uno muestra la fecha y la actividad y enlaza con su ruta. En un empate gana la más antigua; sin valor, «—».

**Filtros y ubicación**
- **Filtros:** una actividad o «Todas», y varias etiquetas a la vez; la ruta debe tenerlas todas.
- **Reparto:** respeta el periodo y las etiquetas, pero ignora el filtro de actividad y resalta la elegida.
- **Ubicación:** en `/` con sesión; sin ella se mantiene la presentación. Al entrar sin destino se va al panel, no al historial. Modifica la spec `aplicacion-web`.
- **Dirección:** guarda el periodo y los filtros, con las etiquetas por identificador. Ante un valor no válido, la API devuelve 400 y la web ignora solo ese valor, como el historial. Por defecto se ve el mes actual, «Todas» y sin etiquetas.
- **Vista anual del calendario:** en el historial, no en el panel. Muestra doce meses pequeños con los días con rutas marcados y usa los filtros del calendario. Al pulsar un mes se abre su vista mensual. Modifica la spec `historial-rutas`.

**Casos límite**
- **Fechas:** la semana empieza en lunes. Una ruta que cruza la medianoche cuenta entera en el día en que empezó, según la zona horaria actual de la cuenta.
- **Días o meses sin rutas:** barra a cero, y hueco en la media.
- **Rutas sin altitud:** no suman desnivel ni compiten por su récord, y se avisa de cuántas son. Si ninguna la tiene, se muestra «—».
- **Papelera:** sus rutas no cuentan hasta que se restauran.
- **Estados:** se distinguen la cuenta sin rutas, que invita a importar; el periodo vacío; los filtros sin resultados, con un botón para quitarlos, y el error, con un botón para reintentar.
- **Permisos:** solo rutas propias, también para el administrador. Una etiqueta ajena responde igual que una inexistente.

**Enfoque técnico previsto:** sin tablas ni dependencias nuevas. Las cifras ya se guardan por ruta, y una ruta sin altitud tiene vacías la mínima y la máxima. Los totales se calculan al consultar y la API agrupa por días, sin depender de las tablas de zonas horarias de MariaDB.

**Fuera de este cambio:** comparación con el periodo anterior, objetivos, mejores tiempos por distancia y exportación de estadísticas.

## Mejoras técnicas pendientes

Proceden de la verificación de `base-proyecto-y-ci`. Ninguna es crítica.

| N.º | Mejora | Cuándo |
|---|---|---|
| 1 | [x] Una dirección con parámetros mal codificada (`%ZZ`) devuelve 500 en lugar de 400 | Resuelta en `cuentas-y-acceso` |
| 2 | [x] Si MariaDB rechaza la conexión, por ejemplo por la contraseña, el registro no indica el motivo | Resuelta en `cuentas-y-acceso` |
| 3 | [ ] Repetir la publicación de una versión antigua haría retroceder `latest` | Sin fecha |
| 4 | [ ] Con varias fusiones muy seguidas en `main`, una publicación intermedia puede cancelarse | Sin fecha |
| 5 | [ ] La web no avisa de una caída del servicio hasta la siguiente consulta | Sin fecha |
| 6 | [ ] Faltan tests que validen el documento OpenAPI contra su esquema y abran la página de la API en un navegador | Sin fecha |
| 7 | [x] Las cifras de una ruta no limitan los parciales: un archivo de 1 KB con puntos separados 89 días da 2,4 millones de parciales a 100 m (416 MB de respuesta) | Resuelta en `historial-y-detalle`: como máximo 5.000 parciales y 5.000 minutos |
| 8 | [ ] Un GPX con miles de tracks tarda decenas de segundos y mantiene abierta la transacción de su cuenta | Sin fecha |

## Mantenimiento

- [ ] Publicar una versión con los arreglos posteriores a la `0.1.0`: parada durante el arranque, mensajes de validación en español y web bajo carpetas ocultas. Pueden salir con `cuentas-y-acceso`.
- [ ] Decidir qué hacer con el [PR #2](https://github.com/izquierdojl/tolochatracks-web/pull/2), que sube TypeScript a la versión 7. No se puede fusionar mientras `typescript-eslint` no la admita.
- [ ] Decidir si hace falta imagen para ARM64. Hoy solo se construye para AMD64.

## Decisiones posteriores a la propuesta inicial

| Fecha | Decisión |
|---|---|
| 27/12/2026 | Los commits no llevan la firma `Co-Authored-By`. |
| 27/12/2026 | Los mensajes de validación son propios y en español; la traducción de Zod queda como respaldo. |
| 27/12/2026 | Ante una parada, la migración en curso termina y no empieza la siguiente. Una de más de 10 segundos puede quedar cortada, porque Docker fuerza el cierre. |
| 27/12/2026 | El límite de la importación es de 100 archivos por subida, en lugar de los 50 previstos. Siguen siendo 25 MB por archivo. |
| 27/12/2026 | Al entrar sin destino se va al historial, no a la portada. |
| 27/12/2026 | El cambio 4 se divide en dos: `historial-y-detalle`, de consulta, y `edicion-y-papelera`, para editar, etiquetar y borrar. |
| 27/12/2026 | La selección múltiple sirve solo para etiquetar y borrar, con las rutas cargadas en la lista y un máximo de 100. |
| 27/12/2026 | Las etiquetas se crean al usarlas y se gestionan en una página. Hasta 40 caracteres y 20 por ruta; no distinguen mayúsculas, sí acentos. |
| 27/12/2026 | Las descargas en GPX y JSON incluyen nombre, notas y etiquetas. La web avisa de que se comparten las notas. |
| 27/12/2026 | La purga de la papelera corre al arrancar y cada hora. Una ruta deja de ser accesible a los 30 días, aunque no se haya purgado. |
| 27/12/2026 | Con `panel-estadisticas`, al entrar sin destino se irá al panel. Sustituye a la decisión de ir al historial, vigente hasta entonces. |

## Fuera de la primera versión

Sincronización con la app Flutter, rutas compartidas, alta manual, planificador, mapa con todas las rutas, fotos, equipamiento y formatos FIT, TCX y KML.

El mapa con todas las rutas es el candidato natural tras `panel-estadisticas`.
