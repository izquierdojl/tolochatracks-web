# Design

## Context

El motivo, las decisiones de producto y los supuestos están en `proposal.md`. Lo que condiciona el diseño, comprobado en el código el 27/12/2026:

- `rutas` ya guarda `inicio`, `actividad`, `distancia`, `tiempo_activo_ms`, `desnivel_positivo` y `altitud_minima`. Esta última es nula si ningún punto válido tiene altitud; en ese caso `desnivel_positivo` es 0.
- `filtered()` (`apps/api/src/tracks/list.ts`) aplica cuenta, papelera, actividad, intervalo, texto y etiquetas. Parte de `visibleRoutes()`, el único punto de lectura permitido. Una etiqueta ajena o inexistente da un resultado vacío.
- `apps/api/src/tracks/dates.ts` convierte días y meses de la cuenta en instantes con `Temporal`, sin usar `CONVERT_TZ`, y `localDate()` hace lo contrario.
- `calendar()` ya reparte en Node las rutas de un mes por días.
- En la web, `readFilters`, `knownTags` y `withParams` (`tracks/filters.ts`) leen y escriben la dirección; `TagFilter`, `Choice`, `LoadError` y los formatos de `tracks/format.ts` se pueden reutilizar.
- `safeReturn` (`auth/returnTo.ts`) decide el destino al entrar con la constante `HOME`, hoy `/rutas`.
- «Reintentar» de `ServiceNotice` solo vuelve a consultar el estado del servicio, no la sesión.
- `TrackPage` se carga aparte para que Recharts y Leaflet no pesen en las demás páginas.

## Goals / Non-Goals

**Goals:**

- Que ninguna consulta abra un trazado.
- Que toda lectura pase por `filtered()`, para no repetir los filtros de cuenta y papelera.
- Que cambiar de periodo no vuelva a calcular los récords.
- Que la presentación pública no descargue Recharts.

**Non-Goals:**

- Guardar sumas precalculadas o una caché en el servidor.
- Unificar los totales del historial con los del panel: el historial sigue mostrando 0 m cuando falta la altitud.

## Decisions

### 1. Organización

```text
apps/api/src/
  tracks/dates.ts       periodos, además de días y meses
  tracks/overview.ts    sumas de un periodo (reparto puro) y su consulta
  tracks/records.ts     récords
  tracks/calendar.ts    se añade el año
  routes/overview.ts    /estadisticas y /estadisticas/records
apps/web/src/
  pages/HomePage.tsx        elige entre presentación y panel
  pages/WelcomePage.tsx     la presentación actual
  pages/OverviewPage.tsx    el panel, con carga aparte
  components/overview/      gráfica, reparto y récords
  components/tracks/YearView.tsx
  tracks/overview.ts        dirección del panel, periodos y textos (puro)
```

### 2. Operaciones

Todas con acceso `account` y con la zona horaria de la cuenta.

| Operación | Parámetros | Respuesta |
|---|---|---|
| `GET /estadisticas` | `periodo` (`semana`, `mes`, `anual`; por defecto `mes`), `fecha` (`AAAA-MM-DD`; por defecto, hoy), `actividad`, `etiqueta` repetible | Abajo |
| `GET /estadisticas/records` | `actividad`, `etiqueta` repetible | `{distancia, tiempoActivo, desnivelPositivo}`, cada uno `{valor, ruta: {id, nombre, actividad, inicio}}` o nulo |
| `GET /rutas/calendario/anual` | `anio` (`AAAA`), `actividad`, `texto`, `etiqueta` repetible | `{anio, dias, totales}`, con los `dias` y `totales` de `/rutas/calendario` |

Respuesta de `/estadisticas`:

```text
{ periodo, desde, hasta,                 primer y último día, AAAA-MM-DD
  totales: Cifras,
  tramos: [{ desde, ...Cifras }],        día, o día 1 de cada mes
  actividades: [{ actividad, ...Cifras }],   solo las que tienen rutas, en el orden de ACTIVITIES
  sinFiltros: { cuenta, periodo } }      número de rutas sin aplicar filtros

Cifras = { rutas, distanciaMetros, tiempoActivoSegundos,
           desnivelPositivoMetros | null, rutasSinAltitud, velocidadMedia | null }
```

- Los récords se dan en metros o segundos.
- Los parámetros `actividad` y `etiqueta` usan los mismos esquemas que `GET /rutas`, que se extraen a `routes/fields.ts`.
- `sinFiltros` permite a la web distinguir la cuenta sin rutas, el periodo vacío y los filtros sin resultados con una sola petición.
- `anual` y `anio` evitan la «ñ» en las direcciones.
- **Alternativa:** una sola operación con los récords dentro. Se descarta porque los repetiría con cada flecha y un fallo dejaría sin nada toda la página.

### 3. Periodos

`dates.ts` añade una función que, a partir de `periodo` y `fecha`, da `desde`, `hasta` y los días iniciales de los tramos, con `Temporal.PlainDate`: `dayOfWeek` para el lunes y `daysInMonth` para el mes. El intervalo de instantes sale de `dayRange(desde, hasta)`, que ya resuelve los días de 23 y 25 horas.

`fecha` admite de `1000-01-06` a `9999-12-26`, el primer lunes y el último domingo que caben enteros en una columna `datetime`. Fuera de ahí se responde 400.

### 4. Sumas en Node

Una consulta trae las rutas del periodo con `filtered()` **sin la actividad**, solo con las seis columnas necesarias, y una función pura las reparte:

- `actividades` usa todas las filas.
- `totales` y `tramos` usan las de la actividad elegida.
- El desnivel suma solo las filas con `altitud_minima` no nula. Es nulo si hay rutas y ninguna la tiene; sin rutas es 0.
- `velocidadMedia` es distancia entre tiempo. Es nula sin tiempo activo, y en `totales` y `tramos` también si no se filtra por actividad.

`sinFiltros` sale de una segunda consulta, sobre `visibleRoutes()`, que cuenta todas las rutas y las del intervalo.

**Alternativa:** `GROUP BY` en MariaDB por día local. Exige `CONVERT_TZ` con las tablas de zonas cargadas, que la instalación no garantiza. Un año son como mucho unos miles de filas pequeñas, así que traerlas es asumible.

### 5. Récords

Tres consultas con `filtered()`, sin intervalo: valor mayor que 0, orden por valor descendente, `inicio` e `id` ascendentes, y `limit 1`. La del desnivel exige `altitud_minima` no nula. No se añaden índices: la clave de `cuenta_id` ya limita la búsqueda, como en el historial.

### 6. Calendario anual

El reparto por días de `calendar()` se extrae para usarlo con el intervalo del mes o del año. El año por defecto sigue la regla del mes: el de la ruta más reciente que cumple el filtro.

En la web, la dirección es `/rutas?vista=anual&anio=2026`:

- La pestaña «Calendario» queda activa en ambas vistas y, desde el año, no sale de él; dentro, los enlaces «Mes» y «Año» cambian entre ellas.
- De mes a año se pasa el año que se estaba viendo. De año a mes con el enlace «Mes», se abre el `mes` de la dirección si es de ese año; si no, el último mes con rutas o, si no hay, enero.
- Pulsar un mes añade una entrada al historial del navegador, para que «atrás» vuelva al año. Las flechas la sustituyen, como en el mes.
- Las fechas de la lista se conservan sin aplicarse, como en la vista mensual.
- Cada mes es un botón cuyo nombre accesible incluye las rutas y la distancia; su cuadrícula, hecha con `monthGrid`, queda oculta al lector de pantalla. El día con rutas lleva fondo relleno y negrita. Hay dos columnas a 360 píxeles y más en pantallas anchas.

### 7. Inicio

`HomePage` decide según `useSession()`:

| Sesión | Se ve |
|---|---|
| Comprobándose | Carga, para no mostrar un instante la presentación |
| Iniciada | El panel, con `React.lazy` |
| Iniciada con cambio pendiente | Redirección a `/cambiar-clave` |
| Sin iniciar | La presentación |
| No se puede comprobar | La presentación, sin datos de nadie. Si el servicio está caído lo explica `ServiceNotice`; si solo falla la sesión, un aviso con «Reintentar» |

En el último caso, cuando `useHealth()` vuelve a responder bien, `HomePage` repite la consulta de la sesión: «Reintentar» por sí solo no lo haría.

`HOME` pasa a ser `/` en `returnTo.ts`. `withReturn` ya omite `volver` cuando se viene de `/`, y conserva `/?periodo=…` si la sesión caduca viendo otro periodo. La presentación deja de anunciar como futuras la edición y las estadísticas.

### 8. Dirección y controles del panel

`/?periodo=mes&fecha=2026-05-01&cifra=distancia&actividad=senderismo&etiqueta=3&etiqueta=8`

- Lo que coincide con la vista por defecto se omite. Sin `fecha`, es hoy en la zona de la cuenta, calculado con `Intl`.
- Las flechas ponen en `fecha` el primer día del periodo nuevo. Cambiar de tipo conserva `fecha`.
- `cifra` admite `rutas`, `distancia`, `tiempo`, `desnivel` y `media`. Con `media` y sin una actividad válida se muestra la distancia.
- Las etiquetas pasan por `knownTags`: hasta saber cuáles existen no se pide nada, como en el historial.
- Los cambios sustituyen la entrada del historial del navegador, como en el historial de rutas.
- El título usa «21–27 dic 2026», «28 dic 2026 – 3 ene 2027», «Diciembre de 2026» y «2026», y se anuncia al cambiar.
- Se conservan los datos anteriores hasta que llegan los nuevos, atenuados y con `aria-busy`.
- Las claves de las dos consultas se añaden a `useRefresh`, para que editar, borrar o restaurar una ruta actualice el panel. La del calendario anual empieza por `calendar`, que ya está incluida.

`Choice` gana la posibilidad de desactivar una opción y asociarla a un texto, para la media.

### 9. Gráfica

Recharts, con el aspecto de `components/tracks/Charts.tsx`: de ahí se extraen los estilos comunes de ejes y ventana emergente.

- **Sumas:** `BarChart` con `--route`. Las rutas usan solo enteros; la distancia va en kilómetros, el tiempo en horas y el desnivel en metros. Un tramo cuyo desnivel no tiene valor queda en hueco.
- **Media:** `LineChart` con puntos visibles y `connectNulls` desactivado, para que un día aislado se vea. En min/km se dibujan los segundos por kilómetro con el eje invertido, y se indica que más arriba es más rápido.
- **Ejes:** iniciales en la semana y en el año, y números en el mes, donde Recharts omite los que no caben.
- **Accesibilidad:** la ventana emergente se recorre con las flechas, como en el detalle. Los mismos datos van en una tabla visible solo para el lector de pantalla.

### 10. Reparto y récords

- El reparto es una lista de bloques, no una tabla de seis columnas, que no cabe en 360 píxeles. La barra y el porcentaje corresponden a la cifra elegida, o a la distancia con `media`. El orden es de mayor a menor y, si empatan, el de `ACTIVITIES`. Sin valor o con un total de 0, el porcentaje es «—».
- La actividad elegida lleva borde, el texto «Elegida» y `aria-current`.
- Un récord muestra el nombre de la ruta o, si no tiene, su actividad. Todo el bloque es un enlace a `/rutas/:id`.

### 11. Pruebas

- La función de reparto y los periodos se prueban sin base de datos. La consulta, los filtros y la privacidad, contra MariaDB, con el instante actual inyectado.
- Playwright usa los generadores de rutas ficticias existentes y fija la fecha del navegador donde el resultado dependa de hoy.
- Los tests que esperan el historial al entrar (`cuentas.spec.ts` y `returnTo.test.ts`) se cambian porque cambia la spec, no para que pasen.

## Risks / Trade-offs

- [Una cuenta con muchas rutas en un año trae miles de filas] → Son seis columnas pequeñas y nunca trazados. Si hiciera falta, se podrían guardar sumas por día más adelante.
- [Quien usaba el historial como pantalla de entrada pasa por el panel] → Decisión de producto; «Rutas» sigue en la navegación.
- [La primera visita al inicio con sesión descarga Recharts] → Carga aparte, compartida con el detalle y guardada por el navegador.
- [Si la API no responde, una persona con sesión ve la presentación] → No contiene datos, el aviso lo explica y al recuperarse aparece el panel.
- [El total de desnivel del historial puede mostrar 0 m donde el panel muestra «—»] → Aceptado y fuera de alcance; las sumas con altitud coinciden.
- [Las etiquetas del filtro viajan en la dirección] → Solo su identificador, nunca el nombre.

## Migration Plan

Sin migraciones ni variables nuevas: basta con actualizar la imagen. Para volver atrás, se arranca la imagen anterior sin revertir nada en la base de datos.
