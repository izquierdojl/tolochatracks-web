# Design

## Context

La motivación, las diferencias y las decisiones ya tomadas están en `proposal.md`. Condicionan el diseño:

- **Workflows actuales.** `ci.yml` (`calidad`) se ejecuta en push a `dev` y en PR a `dev` y `main`. `ci-main.yml` (`integracion`, `navegador`, `imagen`, `version`) solo en PR a `main`. `publish.yml` se ejecuta en push a `main`, sin esperar a nada.
- **Protección de `main`.** Es clásica, no un ruleset: PR obligatorio sin aprobaciones, los cinco checks, administradores incluidos, sin forzar ni borrar, y sin exigir la rama al día.
- **Duraciones reales** (28/12/2026): `calidad` 1 min, `integracion` y `navegador` 3 min, `imagen` 2 min, publicación 2 min y medio.
- **Los tests leen los YAML.** `scripts/test/ci.test.ts`, `release.test.ts` y `repo-check.test.ts` comprueban la estructura de los workflows, así que cambian con ellos.
- **Un mismo commit puede tener varias ejecuciones de la CI.** El último commit de `dev` tiene la del push y la del PR a `main`. Y al sincronizar `main` en `dev` con avance rápido, el commit de fusión tiene la de `main` y la de `dev` (ocurrió con `49c8677`).
- **Lo hecho con `GITHUB_TOKEN` no dispara otros workflows**, salvo `workflow_dispatch`. Una fusión automática en `dev` no lanza la CI de `dev`.

Referencias, solo de lectura: `~/tmp/publicacion-automatica-main.md` y los workflows de `tolocharadio` y `tolochahome`. Este documento contiene lo necesario si no están disponibles.

## Goals / Non-Goals

**Goals:**

- Que solo se publique un commit de `main` comprobado.
- Que añadir o quitar una comprobación no obligue a cambiar los ajustes de GitHub.
- Que cualquier duda (check omitido, cancelado, sin datos o sin tipo) detenga el proceso en lugar de dejarlo pasar.

**Non-Goals:**

- Copiar literalmente los workflows de los otros proyectos.
- Reducir la CI omitiendo trabajos según los archivos tocados.

## Decisions

### 1. Un solo workflow de CI

`ci-main.yml` se integra en `ci.yml`, porque un trabajo solo puede depender (`needs`) de otros del mismo workflow. Los cinco trabajos conservan su nombre y sus pasos.

| Trabajo | Push a `dev`, PR a `dev` | PR de Dependabot a `dev` | PR a `main` | Push a `main` |
|---|---|---|---|---|
| `calidad` | Sí | Sí | Sí | Sí |
| `integracion` | No | Sí | Sí | Sí |
| `navegador` | No | Sí | Sí | Sí |
| `imagen` | No | No | Sí | No: la construye y prueba `publish` |
| `version` | No | No | Sí | No: tras crear la etiqueta fallaría al repetirse |

Disparadores: `push` y `pull_request` a `dev` y `main`. Condiciones de los trabajos:

```yaml
# integracion y navegador
if: github.base_ref == 'main' || github.ref == 'refs/heads/main' || github.event.pull_request.user.login == 'dependabot[bot]'
# imagen y version
if: github.base_ref == 'main'
```

Concurrencia: en `main` cada commit tiene su propio grupo, para que ninguna comprobación se cancele ni quede sustituida en la espera.

```yaml
concurrency:
  group: ci-${{ github.event_name }}-${{ github.ref == 'refs/heads/main' && github.sha || github.ref }}
  cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}
```

- **Por qué no `paths-filter`:** añade una Action de terceros y casos en los que no se comprueba nada. La CI completa dura unos 3 minutos.
- **Por qué no omitir `calidad` en el PR `dev` → `main`, como el flujo común:** el commit puede no haberse comprobado en `dev` (las fusiones automáticas no lanzan la CI) o haber fallado allí. Repetirla cuesta un minuto.

### 2. `ci-ok` para `main` y `ci-dev-ok` para `dev`

El trabajo final tiene `needs` de los cinco, `if: always()` y un nombre que depende del destino:

```yaml
ci-ok:
  name: ${{ (github.base_ref == 'main' || github.ref == 'refs/heads/main') && 'ci-ok' || 'ci-dev-ok' }}
```

- **Por qué dos nombres:** con uno solo, el `ci-ok` del push a `dev`, que solo incluye `calidad`, quedaría en el mismo commit que el del PR a `main` y terminaría antes. GitHub solo tiene en cuenta el último grupo de comprobaciones de cada workflow, pero con el PR ya abierto ambos nacen casi a la vez. `publish` tendría la misma ambigüedad tras sincronizar `main` en `dev`. Con dos nombres, `ci-ok` siempre significa «comprobación de `main`».
- **No se omite el trabajo en `dev`:** GitHub da por superado un check requerido que se omite.

El paso compara la lista de trabajos exigidos con sus resultados. A diferencia del flujo común, un trabajo exigido que se omite es un error:

```yaml
env:
  REQUIRED: >-
    ${{ github.base_ref == 'main' && 'calidad integracion navegador imagen version'
    || (github.ref == 'refs/heads/main' || github.event.pull_request.user.login == 'dependabot[bot]') && 'calidad integracion navegador'
    || 'calidad' }}
  RESULTS: >-
    calidad=${{ needs.calidad.result }} integracion=${{ needs.integracion.result }}
    navegador=${{ needs.navegador.result }} imagen=${{ needs.imagen.result }} version=${{ needs.version.result }}
run: |
  failed=0
  for job in $REQUIRED; do
    case " $RESULTS " in
      *" $job=success "*) ;;
      *) echo "::error::$job no ha terminado bien ($RESULTS)"; failed=1 ;;
    esac
  done
  exit "$failed"
```

Solo usa `bash`, así que los tests pueden ejecutar el propio texto del paso con distintos valores de `REQUIRED` y `RESULTS`.

### 3. Espera compartida en `scripts/wait-check.ts`

`publish` y la fusión automática esperan a un check de un commit. La lógica va en un script, sin dependencias, en lugar de repetir `bash` en dos workflows:

```text
node scripts/wait-check.ts <nombre> <commit> <minutos>
```

- Consulta con `gh api` los `check-runs` del commit con ese nombre (`check_name`) y toma el más reciente. Repositorio en `GITHUB_REPOSITORY` y token en `GH_TOKEN`.
- Una función pura decide: terminado con `success`, continuar; terminado con cualquier otro resultado, también `skipped` o `neutral`, error; sin terminar o sin datos, esperar 10 segundos.
- Un fallo puntual de la consulta cuenta como «sin datos». Al agotar el tiempo termina con error y lo indica.
- La espera y la consulta se pasan como parámetros, para probarla sin red ni pausas.

### 4. `publish.yml`

```text
preflight (contents: read, checks: read)
  1. Falla si github.ref no es refs/heads/main
  2. node scripts/wait-check.ts ci-ok "$GITHUB_SHA" 20
publicar (needs: preflight; contents: write, packages: write)
  pasos actuales, en el mismo orden
```

- Disparadores: `push` a `main` y `workflow_dispatch`. Los permisos se declaran por trabajo; el workflow queda en `contents: read`.
- **20 minutos en lugar de 10:** aquí la CI incluye MariaDB y Playwright, y puede haber cola de máquinas.
- **`queue: max` en `concurrency`**, con el grupo `publish` y `cancel-in-progress: false`. Por defecto GitHub solo mantiene una ejecución en espera y cancela las demás; la nueva espera a la CI alargaría esa ventana. Resuelve la mejora pendiente 4.
- **`planRelease` recibe además la última versión publicada** (`latestPublished` de `version.ts`) y falla si la actual es anterior. Resuelve la mejora pendiente 3. Si coinciden, sigue permitiendo completar una publicación a medias. GitHub no garantiza el orden de la cola: si una versión antigua llega tarde, se rechaza y `latest` no retrocede.
- Se mantienen `docker build`, `npm run smoke`, Trivy y las etiquetas `X.Y.Z` y `latest`. No se fija la versión exacta de Node como en los otros proyectos: el Dockerfile ya toma el último parche de `node:26-alpine` en cada construcción, y aquí no se publica la etiqueta `node<versión>`.
- No hay nada que lanzar tras crear la etiqueta, así que no hace falta el permiso `actions: write`.

### 5. Fusión automática solo para npm

`dependabot-auto-merge.yml`, con el evento `pull_request` (`opened`, `reopened`, `synchronize`), permisos `contents: write`, `pull-requests: write` y `checks: read`, y concurrencia por PR que cancela la anterior:

1. El trabajo solo se ejecuta si el autor es `dependabot[bot]` y la base es `dev`.
2. `dependabot/fetch-metadata@v3` obtiene el ecosistema y el mayor salto de versión del PR. Solo comprueba el autor del primer commit, así que un paso propio consulta todos y falla si alguno no es de Dependabot o no tiene la firma verificada.
3. Los pasos siguientes exigen `package-ecosystem == 'npm_and_yarn'` y `update-type` igual a `version-update:semver-minor` o `version-update:semver-patch`. Si falta el tipo de alguna dependencia, el PR queda a mano: `update-type` ignora los vacíos de un grupo, por lo que se mira también `updated-dependencies-json`.
4. Se descarga **`dev`**, no la rama del PR, con `persist-credentials: false`. Así el token de escritura nunca convive con código del PR. Hace falta `actions/setup-node`, pero no `npm ci`.
5. `node scripts/wait-check.ts ci-dev-ok "$HEAD_SHA" 30`.
6. `gh pr merge --squash --match-head-commit "$HEAD_SHA" "$PR_URL"`.

- **Por qué no `gh pr merge --auto`:** `dev` no tiene checks requeridos y fusionaría al instante.
- **Por qué MariaDB y navegador en estos PR:** nadie los revisa, y una actualización de `mysql2`, Kysely, React o Playwright puede romper lo que `calidad` no prueba.
- **Por qué GitHub Actions queda fuera:** `GITHUB_TOKEN` no puede fusionar cambios en `.github/workflows/`, y ningún permiso lo habilita. En los otros dos proyectos, todos los PR de Actions fusionados los fusionó una persona. Alternativa descartada: un token personal como secreto.
- **Por qué `pull_request` y no `pull_request_target`:** el bloque `permissions` basta para dar escritura al token en los PR de Dependabot, como ya ocurre en los otros proyectos, y evita ejecutar con privilegios ante PR de terceros.
- **El código de la dependencia nueva sí se ejecuta en `ci.yml`**, con permiso de solo lectura, igual que hoy.

### 6. Protección y `repo:check`

`REQUIRED_CHECKS` pasa a ser `["ci-ok"]`. Los demás controles de `repo-check.ts` no cambian, incluido el de administradores: `publish` solo crea etiquetas, no escribe en `main`, así que no necesita ninguna excepción.

### 7. Sincronizar `main` en `dev` a mano

Tras publicar, y con el árbol limpio:

```sh
git switch dev
git pull --ff-only
git fetch origin
git merge origin/main
git push origin dev
```

Si `dev` no ha avanzado, es un avance rápido; si ha avanzado, crea un commit de fusión. No se automatiza: el envío con `GITHUB_TOKEN` no lanzaría la CI de `dev` y podría fallar si la fusión incluye workflows. Tampoco bloquea el PR siguiente, porque la protección no exige la rama al día.

### 8. Tests

Vitest, en `scripts/test/`, con el nombre del escenario en cada test:

| Escenarios | Test |
|---|---|
| Resultado único, comprobación de `main`, PR a `main` | `ci.test.ts`: estructura de `ci.yml` y ejecución del paso de `ci-ok` con `bash` |
| Publicación condicionada | `wait-check.test.ts` con respuestas simuladas, y `release.test.ts` para el orden de los trabajos |
| Orden de las publicaciones, relanzar a mano, otra rama | `release.test.ts` |
| Fusión automática | `dependabot.test.ts`: condiciones, permisos, rama descargada y orden de los pasos |
| Configuración de la protección | `repo-check.test.ts` |

Los tipos de `scripts/test/yaml.ts` se amplían con `name`, `needs`, `permissions`, `concurrency` y `env`. Los tests de estructura no prueban GitHub: el comportamiento real se comprueba en el estreno.

## Risks / Trade-offs

- [En el PR que estrena el cambio, los trabajos omitidos del push a `dev` cuentan como superados para la protección antigua] → Cambiar la protección a `ci-ok` antes de fusionar ese PR, y no fusionar hasta ver `ci-ok` correcto.
- [Un test inestable de Playwright bloquea una publicación ya fusionada] → Repetir la CI de ese commit y, cuando termine bien, relanzar `publish`. En ese orden: si no, encontraría el resultado fallido anterior.
- [Una actualización menor rompe algo que no cubren los tests] → Solo llega a `dev`; el PR a `main` lo comprueba todo y lo fusiona una persona.
- [Las fusiones automáticas no lanzan la CI de `dev`] → El PR ya se ha comprobado y el PR a `main` no omite nada.
- [Dos PR de Dependabot chocan en `package-lock.json`] → El segundo no se fusiona; Dependabot lo rehace y se vuelve a comprobar.
- [Una publicación a medias no se puede completar si después salió otra versión] → Aceptado: la versión nueva la sustituye.
- [`update-type` llega vacío en PR agrupados] → El PR queda a mano. Se revisa con el primer PR agrupado real.

## Migration Plan

Los pasos de GitHub los hace o autoriza una persona. No hay migraciones de base de datos.

1. Implementar en `dev` y subir la versión a `0.4.1`, o al parche siguiente si ya hay otra publicada.
2. Abrir el PR de `dev` a `main` y esperar a que `ci-ok` termine bien. Los cinco nombres antiguos se conservan, así que la protección vigente no lo bloquea.
3. **Antes de fusionar**, sustituir los checks requeridos por `ci-ok`, en **Settings → Branches** o con:

   ```sh
   gh api -X PATCH repos/izquierdojl/tolochatracks-web/branches/main/protection/required_status_checks \
     -F strict=false -f 'contexts[]=ci-ok'
   ```

4. Ejecutar `npm run repo:check` y fusionar con commit de merge.
5. Comprobar que `publish` espera a `ci-ok` y que existen las imágenes `0.4.1` y `latest`, la etiqueta y la release.
6. Relanzar `gh workflow run publish.yml --ref main` y comprobar que no duplica nada.
7. Sincronizar `main` en `dev`.
8. Con el siguiente PR semanal de npm, comprobar la fusión automática. No bloquea el archivo del cambio.

**Vuelta atrás:** primero restaurar en la protección los cinco checks (`calidad`, `integracion`, `navegador`, `imagen` y `version`) y después revertir en `dev` y abrir el PR. En el orden contrario, el PR quedaría bloqueado esperando un `ci-ok` que ya no existe. Para detener solo la fusión automática basta con desactivar su workflow en GitHub. Las imágenes publicadas no se ven afectadas.
