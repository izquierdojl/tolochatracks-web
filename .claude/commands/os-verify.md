---
description: Verificar la implementación contra la spec
argument-hint: "[nombre-del-cambio]"
model: opus
context: fork
background: false
allowed-tools:
  - Skill(openspec-apply-change)
  - Skill(openspec-archive-change)
  - Skill(openspec-explore)
  - Skill(openspec-propose)
  - Skill(openspec-sync-specs)
  - Skill(openspec-verify-change)
  - Bash(openspec *)
disable-model-invocation: true
---
<!-- generado por sdd-template: no editar, usar "sdd sync" -->
Usa la skill `openspec-verify-change` con el cambio: $ARGUMENTS

Si no se indica el nombre y hay más de un cambio activo, termina listándolos.
No modifiques código ni documentos. Ejecuta typecheck y tests del proyecto.
No des un requisito por cumplido sin citar fichero y línea. Informa como CRITICAL, WARNING o SUGGESTION.
