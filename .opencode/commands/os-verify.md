---
description: Verificar la implementación contra la spec
model: claude-agent/opus
subagent: true
---
<!-- generado por sdd-template: no editar, usar "sdd sync" -->
Usa la skill `openspec-verify-change` con el cambio: $ARGUMENTS

Si no se indica el nombre y hay más de un cambio activo, termina listándolos.
No modifiques código ni documentos. Ejecuta typecheck y tests del proyecto.
No des un requisito por cumplido sin citar fichero y línea. Informa como CRITICAL, WARNING o SUGGESTION.
