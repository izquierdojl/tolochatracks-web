# Hoja de ruta

Seguimiento de lo que queda por hacer y de las decisiones que lo condicionan. Actualízalo al archivar un cambio o al tomar una decisión nueva.

- **Las specs mandan:** lo ya construido se describe en `openspec/specs/`, no aquí.
- **Decisiones de producto iniciales:** están completas en la [propuesta de `base-proyecto-y-ci`](../openspec/changes/archive/2026-12-27-base-proyecto-y-ci/proposal.md). Aquí solo se resumen.

Última revisión: 29/12/2026.

## Cambios planeados

| Orden | Cambio | Contenido | Estado |
|---|---|---|---|
| 1 | `base-proyecto-y-ci` | Estructura, API y web mínimas, MariaDB, Docker y CI | Archivado el 27/12/2026 |
| 2 | `cuentas-y-acceso` | Cuentas, sesiones y preferencias | Archivado el 27/12/2026 |
| 3 | `importacion-y-calculos` | Importar JSON y GPX, y calcular las cifras | Archivado el 27/12/2026 |
| 4 | `historial-y-detalle` | Consultar y descargar rutas | Archivado el 27/12/2026 |
| 5 | `edicion-y-papelera` | Editar, etiquetar, borrar y restaurar rutas | Archivado el 27/12/2026 |
| 6 | `panel-estadisticas` | Panel de estadísticas, calendario anual y récords | Archivado el 27/12/2026 |
| 7 | `configuracion-y-tarjetas` | Vista de tarjetas, vista por defecto, menú de usuario, «Configuración» y avatar | Archivado el 27/12/2026 |
| 8 | `registro-actividad` | Registro por cuenta de importaciones, rutas, etiquetas, accesos, cuenta y descargas | Archivado el 28/12/2026 |
| 9 | `alinear-flujo-publicacion` | CI con resultado único, publicación tras superar la CI y fusión automática de npm | Archivado el 28/12/2026 |
| 10 | `accesorios` | Equipamiento asociado a rutas, con uso y coste, y fotos | Archivado el 29/12/2026 |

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

Archivado el 27/12/2026. Las specs vigentes describen lo construido; la propuesta y sus decisiones están en [`openspec/changes/archive/2026-12-27-panel-estadisticas`](../openspec/changes/archive/2026-12-27-panel-estadisticas/proposal.md).

- [x] Evolución por semana, mes y año.
- [x] Vista anual del calendario.
- [x] Reparto por actividad y filtro por etiqueta.
- [x] Récords de distancia, tiempo activo y desnivel positivo.

### 7. `configuracion-y-tarjetas`

Archivado el 27/12/2026. Las specs vigentes describen lo construido; la propuesta y sus decisiones están en [`openspec/changes/archive/2026-12-27-configuracion-y-tarjetas`](../openspec/changes/archive/2026-12-27-configuracion-y-tarjetas/proposal.md).

- [x] Vista de tarjetas en el historial, con las mismas funciones que la lista.
- [x] Vista por defecto del historial, guardada en la cuenta.
- [x] «Mi cuenta» pasa a «Configuración», y «Acerca de» pasa a ser una sección suya.
- [x] Menú de usuario con «Configuración», «Cuentas» y «Cerrar sesión».
- [x] Avatar propio, recortado y preparado en el navegador.

### 8. `registro-actividad`

Archivado el 28/12/2026. Las specs vigentes describen lo construido; la propuesta y sus decisiones están en [`openspec/changes/archive/2026-12-28-registro-actividad`](../openspec/changes/archive/2026-12-28-registro-actividad/proposal.md).

- [x] Página «Registro» en el menú de usuario, con filtros por tipo, origen, fechas y «Solo errores», y vaciado con confirmación.
- [x] Anota las importaciones desde la web y desde la app, también las que fallan enteras, con el nombre del archivo que envía la web.
- [x] Anota ediciones, papelera, restauraciones, eliminaciones, purgas automáticas, etiquetas, accesos, cambios de cuenta, acciones del administrador y descargas.
- [x] Un año de conservación. Al eliminar definitivamente una ruta, sus entradas solo conservan la fecha y la actividad.
- [x] La app Android ya envía rutas a la API desde la 0.14.0: se corrige lo que decían `AGENTS.md` y esta hoja.

### 9. `alinear-flujo-publicacion`

Archivado el 28/12/2026. Las specs vigentes describen lo construido; la propuesta y sus decisiones están en [`openspec/changes/archive/2026-12-28-alinear-flujo-publicacion`](../openspec/changes/archive/2026-12-28-alinear-flujo-publicacion/proposal.md). Se estrenó con la `0.4.2`; la `0.4.1` no llegó a publicarse.

- [x] La CI se ejecuta también en `main` y se resume en `ci-ok`, único check requerido. En `dev`, el resumen es `ci-dev-ok`.
- [x] La publicación espera a `ci-ok`, se puede relanzar a mano y no hace retroceder `latest`.
- [x] Las actualizaciones menores y de parche de npm se fusionan solas en `dev` tras superar calidad, MariaDB y navegador.
- [ ] Comprobar la fusión automática con el primer PR agrupado de npm de Dependabot.

### 10. `accesorios`

Archivado el 29/12/2026. Las specs vigentes describen lo construido; la propuesta y sus decisiones están en [`openspec/changes/archive/2026-12-29-accesorios`](../openspec/changes/archive/2026-12-29-accesorios/proposal.md).

- [x] Tipos de accesorio gestionados por la cuenta, y accesorios con modelo, precio, fecha de adquisición, actividades por defecto y foto.
- [x] Asignación automática al importar y al crear rutas, y «Añadir a rutas anteriores».
- [x] Retirar y reactivar, y eliminar sin perder el historial de las rutas.
- [x] Cifras de uso y coste: salidas, kilómetros, tiempo activo, coste por salida y coste por kilómetro.
- [x] Foto desde una web, por pegado o por archivo, guardada en la cuenta.
- [x] La API queda preparada para la app Android; la app no se ha tocado.

## Mejoras técnicas pendientes

Proceden de la verificación de `base-proyecto-y-ci`. Ninguna es crítica.

| N.º | Mejora | Cuándo |
|---|---|---|
| 1 | [x] Una dirección con parámetros mal codificada (`%ZZ`) devuelve 500 en lugar de 400 | Resuelta en `cuentas-y-acceso` |
| 2 | [x] Si MariaDB rechaza la conexión, por ejemplo por la contraseña, el registro no indica el motivo | Resuelta en `cuentas-y-acceso` |
| 3 | [x] Repetir la publicación de una versión antigua haría retroceder `latest` | Resuelta en `alinear-flujo-publicacion` |
| 4 | [x] Con varias fusiones muy seguidas en `main`, una publicación intermedia puede cancelarse | Resuelta en `alinear-flujo-publicacion` |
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
| 27/12/2026 | Con dos rutas, la papelera pide confirmación en tarjetas, como en la lista. «Deshacer» solo aparece con una. |
| 27/12/2026 | El avatar solo lo ve su dueño y se guarda en MariaDB. La comprobación del JPEG la hace el servidor, sin decodificar la imagen. |
| 28/12/2026 | El registro lo ve cada cuenta solo para sí misma, dura un año y puede vaciarse; el vaciado deja una entrada. Anota accesos con IP y navegador, y el administrador aparece sin identidad. |
| 28/12/2026 | Las entradas de accesos y cierres se escriben después de responder, también si el cliente corta antes. Una parada espera a lo pendiente hasta 9 segundos. |
| 28/12/2026 | Las actualizaciones menores y de parche de npm se fusionan solas en `dev`. Las mayores y las de GitHub Actions, Docker y MariaDB se revisan a mano. |
| 28/12/2026 | `main` exige solo `ci-ok`, también a los administradores. |
| 29/12/2026 | Los accesorios se muestran con su fecha de adquisición, no con los días de uso ni la antigüedad: casi siempre los días de uso coincidían con las salidas. |
| 29/12/2026 | Reemplazar una ruta conserva sus accesorios sin ajustarlos. |
| 29/12/2026 | Los tests de integración se ejecutan en paralelo, salvo los de la lista `SERIAL`. Los ajustes pequeños ejecutan solo los tests afectados; la batería completa se ejecuta antes de archivar. |

## Fuera de la primera versión

La app Android ya envía rutas a la API desde su versión 0.14.0. Quedan fuera las carpetas vigiladas, los tokens de API y otras formas nuevas de importar, las rutas compartidas, el alta manual, el planificador, el mapa con todas las rutas, las fotos de las rutas y los formatos FIT, TCX y KML.

El mapa con todas las rutas es el candidato natural tras `panel-estadisticas`.
