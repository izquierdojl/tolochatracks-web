# Proposal

## Why

La aplicación sabe cuánto se ha recorrido, pero no con qué. Quien quiere saber cuántos kilómetros llevan unas zapatillas o cuánto le ha costado cada salida con unos bastones tiene que apuntarlo aparte. Este cambio añade un fichero de accesorios que se asocian a las rutas y muestran su uso y su coste.

La hoja de ruta dejaba el equipamiento fuera de la primera versión. La persona responsable ha decidido incorporarlo ahora.

## What Changes

- Página «Accesorios» en la navegación, con una ficha por accesorio: modelo, precio, fecha de adquisición y, si se quiere, descripción, tipo y foto.
- Tipos propios de cada cuenta, como «Zapatillas» o «Bastones», que se crean al escribirlos.
- Un accesorio puede usarse por defecto en las actividades que se elijan. Las rutas nuevas de esas actividades lo reciben al importarse, vengan de la web o de la app.
- Los accesorios de una ruta se ven y se cambian en su detalle, y en lote desde el historial.
- Desde la ficha se puede añadir un accesorio a rutas anteriores.
- Cada accesorio muestra su fecha de adquisición, salidas, kilómetros, tiempo activo, coste por salida y coste por kilómetro.
- Un accesorio se puede retirar sin perder su historial, reactivar o eliminar.
- El registro de actividad anota los cambios en accesorios.

## Decisiones acordadas

Tomadas con la persona responsable el 29/12/2026.

| Tema | Decisión |
|---|---|
| Foto | Se sube o se pega. Un enlace abre en otra pestaña una búsqueda de imágenes con el modelo. El servidor y la web no piden nada a terceros |
| Por defecto | Se marca por actividad, no para todas las rutas |
| Varios por defecto | Solo uno por tipo y actividad. Marcar otro sustituye al anterior, con confirmación. Los accesorios sin tipo no tienen ese límite |
| Tipo | Propio de cada cuenta y opcional. Un accesorio tiene uno como máximo. Los tipos se pueden renombrar, unir y eliminar |
| Rutas ya importadas | Nunca se cambian solas. Desde la ficha se añade el accesorio a las anteriores, desde la fecha de adquisición (editable) y por actividad, viendo antes cuántas son |
| Fin de vida | «Retirar», con fecha: queda marcado como retirado y se puede seguir consultando. «Eliminar» borra la ficha y sus asociaciones, nunca las rutas |
| Cifras | Solo cuentan las rutas asociadas. No hay kilómetros ni salidas iniciales |
| Qué cifras | Salidas, kilómetros, tiempo activo, coste por salida y coste por kilómetro. Ninguna más. Los días de uso se quitaron tras probarlo, porque casi siempre coinciden con las salidas; en su lugar se ve la fecha de adquisición |
| Campos | Modelo, precio y fecha de adquisición, obligatorios. Precio en euros |
| Cambio de actividad | Se quitan los accesorios que se pusieron solos, se ponen los de la nueva actividad y se respetan los puestos a mano. El formulario lo avisa |
| Reemplazar o restaurar una ruta | Conserva sus accesorios, como sus etiquetas |
| Descargas | El GPX y el JSON no incluyen accesorios, y al importar no se leen |
| Registro | Se anotan los cambios en fichas y en rutas, nunca los precios |
| App móvil | No se cambia. La API queda lista para que la use en el futuro |
| Alcance | Un solo cambio |

## Supuestos por revisar

Han surgido al preparar la propuesta. Aprobarla los confirma:

- **Rutas antiguas importadas después:** un accesorio no se asigna solo a una ruta anterior a su fecha de adquisición. Sin esta regla, importar un archivo de hace años le sumaría kilómetros. A mano sí se puede.
- **Reemplazo que cambia la actividad:** también conserva los accesorios sin ajustarlos. Ocurre, por ejemplo, al cambiar la actividad en el móvil, porque la app vuelve a enviar la ruta. Solo se ajustan al corregir la actividad en la web o con la operación de edición de la API.
- **Retirar quita el «por defecto»**, y al reactivar hay que marcarlo de nuevo.
- **Retirado y rutas:** no se puede añadir a rutas posteriores a su retirada; a las anteriores, sí. Las que ya lo tenían lo conservan.
- **Añadir a rutas anteriores** cuenta como puesto a mano: no se quita al corregir la actividad.
- **Uno por tipo y actividad** limita solo el «por defecto». Una ruta puede tener dos zapatillas si se ponen a mano.
- **Límites:** 200 accesorios por cuenta, contando los retirados. Modelo de 1 a 100 caracteres, descripción hasta 1.000, tipo de 1 a 40 y precio de 0 a 100.000 €. Se admiten dos accesorios con el mismo modelo.
- **Foto:** una por accesorio, sin recortar, reducida en el navegador a 1.024 píxeles de lado mayor y 512 KiB.
- **Buscador del enlace:** DuckDuckGo. Solo recibe el modelo, y solo si se pulsa.
- **Asignación automática al importar:** no crea una entrada propia en el registro, porque ya existe la de la importación.
- **Eliminar un accesorio:** su modelo sigue en las entradas anteriores del registro hasta que caducan, igual que las etiquetas.

## Capabilities

### New Capabilities

- `accesorios`: fichas, tipos, foto, uso por defecto, retirada, cifras de uso y coste, y sus páginas.
- `accesorios-rutas`: asociación de accesorios a rutas, a mano, en lote, a rutas anteriores y de forma automática.

### Modified Capabilities

- `historial-rutas`: el listado incluye los accesorios de cada ruta.
- `edicion-rutas`: la edición admite accesorios, y corregir la actividad ajusta los automáticos.
- `importacion-rutas`: las rutas nuevas reciben los accesorios por defecto, y reemplazar o restaurar los conserva.
- `papelera-rutas`: una ruta en la papelera conserva sus accesorios.
- `descarga-rutas`: las descargas no incluyen accesorios.
- `registro-actividad`: se anotan los cambios en accesorios.
- `aplicacion-web`: enlace «Accesorios» en la navegación.

## Fuera de alcance

- Cambios en la app Android y cualquier campo nuevo en el envío de rutas.
- Buscar imágenes dentro de la web, descargar una foto desde una dirección o usar API externas.
- Límite de kilómetros por accesorio y avisos de desgaste.
- Gráficas de uso, y cifras como coste por día, desnivel o primer y último uso.
- Lista de rutas de un accesorio, y filtrar el historial, el calendario o el panel por accesorio.
- Kilómetros o salidas previos a la aplicación.
- Otras monedas, conversiones, gastos de mantenimiento o venta.
- Varias fotos por accesorio y fotos en las rutas.
- Exportar o importar accesorios.
- Compartir accesorios entre cuentas y verlos como administrador.
- Papelera de accesorios: eliminar es definitivo.

## Impact

- **API:** operaciones nuevas bajo `/accesorios`, `/tipos-accesorio` y `/rutas/accesorios`. `PATCH /rutas/:id` admite `accesorios`, y las respuestas de rutas añaden ese campo. Nada de lo actual cambia de forma ni desaparece, así que la app sigue funcionando igual.
- **Datos:** cinco migraciones, de la `0016` a la `0020`, que solo crean tablas. **Revertirlas borra los accesorios, sus fotos y sus asociaciones; las rutas no cambian.**
- **Copias de seguridad:** crecen con las fotos, como máximo unos 100 MB por cuenta.
- **Autenticación:** no cambia.
- **Código:** `apps/api`, `apps/web`, `e2e` y `scripts/smoke.ts`.
- **Documentación:** `README.md`, `docs/instalacion.md` y, al archivar, `docs/hoja-de-ruta.md`.
- **Dependencias nuevas:** ninguna.
