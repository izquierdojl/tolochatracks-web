---
description: Crear la propuesta, specs, diseño y tareas de un cambio
argument-hint: "[descripción del cambio]"
model: opus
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
Usa la skill `openspec-propose` para: $ARGUMENTS

Escribe en los documentos las decisiones ya habladas y lo que queda fuera de alcance: la implementación se hará sin acceso a esta conversación.
