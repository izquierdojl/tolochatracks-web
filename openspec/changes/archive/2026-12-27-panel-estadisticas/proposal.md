# Proposal

## Why

Las rutas ya se pueden importar, consultar, etiquetar y corregir, pero no hay forma de ver cuánto se ha hecho en una semana, un mes o un año, cómo se reparte entre actividades ni cuáles son las mejores marcas. Este cambio añade esa visión de conjunto.

Es el sexto y último cambio de `docs/hoja-de-ruta.md`. Los anteriores están archivados.

## What Changes

- Panel de estadísticas en el inicio (`/`) para quien tiene la sesión iniciada. Sin ella se mantiene la presentación.
- Totales, gráfica de evolución y reparto por actividad de una semana, un mes o un año.
- Récords históricos de distancia, tiempo activo y desnivel positivo.
- Filtros por actividad y por etiquetas en todo el panel.
- Al entrar sin un destino se va al panel. Hoy se va al historial.
- Vista anual en el calendario del historial.

## Decisiones acordadas

Tomadas con la persona responsable el 27/12/2026.

| Tema | Decisión |
|---|---|
| Cifras | Rutas, distancia, tiempo activo, desnivel positivo y media. La gráfica muestra una cada vez y empieza por la distancia |
| Media | Distancia sumada entre tiempo activo sumado, no la media de las medias. En min/km para correr, caminar y senderismo; en km/h para bicicleta y otras |
| Media con «Todas» | No está disponible en la gráfica, con el texto «Elige una actividad para ver la media». Si se estaba viendo y se vuelve a «Todas», la gráfica pasa a distancia. El reparto la muestra siempre por actividad |
| Periodos | Una semana o un mes por días, o un año por meses, con flechas para ir al anterior y al siguiente. Los totales y el reparto son del mismo periodo |
| Fechas | La semana empieza en lunes. Una ruta que cruza la medianoche cuenta entera en el día en que empezó, según la zona horaria actual de la cuenta |
| Días o meses sin rutas | Barra a cero, y hueco en la media |
| Filtros | Una actividad o «Todas», y varias etiquetas a la vez: la ruta debe tenerlas todas |
| Reparto | Respeta el periodo y las etiquetas, pero ignora el filtro de actividad y resalta la elegida |
| Récords | Distancia, tiempo activo y desnivel positivo. Son históricos: no dependen del periodo, pero sí de los filtros. Cada uno muestra la fecha y la actividad y enlaza con su ruta |
| Empates y récords sin valor | Gana la ruta más antigua. Sin un valor mayor que cero, «—» |
| Rutas sin altitud | No suman desnivel ni compiten por su récord, y se avisa de cuántas son. Si ninguna la tiene, «—» en lugar de 0 m |
| Ubicación | En `/` con sesión. Al entrar sin destino se va al panel; sustituye a la decisión de ir al historial |
| Dirección de la página | Guarda el periodo y los filtros, con las etiquetas por identificador. La web ignora solo el valor no válido, como el historial; la API responde 400 |
| Vista por defecto | El mes actual, «Todas» y sin etiquetas |
| Estados | Se distinguen la cuenta sin rutas, que invita a importar; el periodo vacío; los filtros sin resultados, con un botón para quitarlos; y el error, con un botón para reintentar |
| Permisos | Solo rutas propias, también para el administrador. Una etiqueta ajena responde igual que una inexistente |
| Papelera | Sus rutas no cuentan hasta que se restauran |
| Calendario anual | En el historial, no en el panel: doce meses pequeños con los días con rutas marcados. Usa los filtros del calendario. Al pulsar un mes se abre su vista mensual |

## Supuestos por revisar

Han surgido al escribir la propuesta. Aprobarla los confirma:

- **Dibujo de la media:** puntos unidos por una línea, no barras, para que un hueco no parezca un cero. En min/km el eje se invierte: más arriba es más rápido.
- **Cifra elegida:** también se guarda en la dirección, para no perderla al recargar o volver de una ruta.
- **Porcentajes del reparto:** corresponden a la cifra de la gráfica, y a la distancia cuando se ve la media. Solo aparecen las actividades con rutas, de mayor a menor.
- **Cambiar de tipo de periodo:** se pasa al que contiene la fecha que se estaba viendo. De un mes se pasa a la semana de su día 1 o, si es el actual y no se ha cambiado de fecha, a la semana de hoy.
- **Periodos futuros:** se puede avanzar más allá de hoy, como en el calendario.
- **Volver a hoy:** el enlace «Inicio» de la navegación abre la vista por defecto; no hay un botón «Hoy».
- **Año inicial del calendario anual:** el del mes que se estaba viendo o, si no hay, el de la ruta más reciente que cumple el filtro, como ya hace el mes.

## Capabilities

### New Capabilities

- `panel-estadisticas`: totales, evolución y reparto de las rutas de una cuenta en un periodo, y sus récords históricos.

### Modified Capabilities

- `aplicacion-web`: el inicio muestra el panel con sesión y es el destino al entrar.
- `historial-rutas`: consulta y vista anuales del calendario.

## Fuera de alcance

- Comparar con el periodo anterior y fijar objetivos.
- Mejores tiempos en una distancia, como «tu mejor 5 km», y récords de velocidad, ritmo o altitud.
- Exportar estadísticas.
- Elegir un intervalo de fechas libre en el panel.
- Buscar por texto en el panel.
- Reparto por etiqueta: las etiquetas solo filtran.
- Abrir las rutas de un día o un mes pulsando la gráfica.
- Mostrar el aviso de rutas sin altitud en los totales del historial.
- Mapa con todas las rutas.

## Impact

- **API:** tres operaciones nuevas, `GET /estadisticas`, `GET /estadisticas/records` y `GET /rutas/calendario/anual`. Ninguna existente cambia.
- **Datos:** sin migraciones. Las cifras necesarias ya se guardan con cada ruta.
- **Autenticación:** no cambian las sesiones ni los permisos; solo la página que se abre al entrar.
- **Código:** `apps/api`, `apps/web`, `e2e` y `scripts/smoke.ts`. Los tests que esperan el historial al entrar cambian con la spec.
- **Documentación:** `README.md`, `docs/instalacion.md` y `docs/hoja-de-ruta.md`.
- **Dependencias nuevas:** ninguna. Recharts ya está instalado.
