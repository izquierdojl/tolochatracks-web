import type { RouteDefinition } from "../../src/routes/define.ts";

// No se ejecuta: `npm run typecheck` falla si esta operación llegara a compilar.
// @ts-expect-error Toda operación debe declarar quién puede usarla (`access`).
export const sinAcceso: RouteDefinition = {
  method: "get",
  path: "/sin-acceso",
  summary: "Sin declarar el acceso",
  responses: {},
  handler: () => {},
};
