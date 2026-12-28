---
description: Explorar y aclarar requisitos antes de proponer un cambio
argument-hint: "[idea o problema]"
model: sonnet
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
Usa la skill `openspec-explore` para este tema: $ARGUMENTS

Antes de proponer nada, investiga el código y pregúntame de una en una las dudas sobre alcance, casos límite, datos, migraciones, errores y permisos. No des nada por supuesto.
