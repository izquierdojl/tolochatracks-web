---
description: Implementar un cambio aprobado
argument-hint: "[nombre-del-cambio]"
model: sonnet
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
Usa la skill `openspec-apply-change` con el cambio: $ARGUMENTS

Si no se indica el nombre y hay más de un cambio activo, termina listándolos sin modificar nada.
Si algo es ambiguo o te bloquea, para y explícalo. No reduzcas el alcance de la spec.
Al terminar, resume las tareas completadas, los tests ejecutados y lo que quede pendiente.
