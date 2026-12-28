import { z } from "zod";
import { errorSchema } from "./errors.ts";
import { COOKIE_NAME } from "./auth/cookie.ts";
import type { Access, RouteDefinition } from "./routes/define.ts";

type JsonObject = Record<string, unknown>;

function jsonSchema(schema: z.ZodType, io: "input" | "output"): JsonObject {
  const out: JsonObject = z.toJSONSchema(schema, { target: "draft-2020-12", io });
  delete out.$schema;
  return out;
}

/** `/rutas/:id` en Express es `/rutas/{id}` en OpenAPI. */
export function openApiPath(path: string): string {
  return `/api/v1${path}`.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
}

function parameters(route: RouteDefinition): JsonObject[] {
  const declared = route.params ? jsonSchema(route.params, "input") : {};
  const properties = (declared.properties ?? {}) as Record<string, JsonObject>;
  const inPath = [...route.path.matchAll(/:([A-Za-z0-9_]+)/g)].map((match) => ({
    name: match[1]!,
    in: "path",
    required: true,
    schema: properties[match[1]!] ?? { type: "string" },
  }));
  const headers = Object.entries(route.headers ?? {}).map(([name, spec]) => ({
    name,
    in: "header",
    required: spec.required ?? false,
    description: spec.description,
    schema: { type: "string" },
  }));
  if (!route.query) return [...inPath, ...headers];

  const query = jsonSchema(route.query, "input") as {
    properties?: Record<string, JsonObject>;
    required?: string[];
  };
  return [
    ...inPath,
    ...Object.entries(query.properties ?? {}).map(([name, schema]) => ({
      name,
      in: "query",
      required: query.required?.includes(name) ?? false,
      schema,
    })),
    ...headers,
  ];
}

const REQUIREMENTS: Record<Exclude<Access, "public">, string> = {
  session: "Requiere sesión, aunque esté pendiente cambiar la contraseña.",
  account: "Requiere sesión, sin un cambio de contraseña pendiente.",
  admin: "Requiere sesión de administrador, sin un cambio de contraseña pendiente.",
};

function operation(route: RouteDefinition): JsonObject {
  const responses: JsonObject = {};
  for (const [status, spec] of Object.entries(route.responses)) {
    const contentTypes = [spec.contentType ?? "application/json"].flat();
    // Un archivo, a diferencia de un JSON de la API, no tiene un esquema propio.
    const fallback = spec.contentType ? { type: "string", format: "binary" } : {};
    const media = { schema: spec.schema ? jsonSchema(spec.schema, "output") : fallback };
    responses[status] = {
      description: spec.description,
      // Un 204 no lleva cuerpo.
      ...(status === "204"
        ? {}
        : { content: Object.fromEntries(contentTypes.map((type) => [type, media])) }),
    };
  }
  responses.default = {
    description: "Error",
    content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
  };

  const params = parameters(route);
  return {
    summary: route.summary,
    ...(route.access === "public"
      ? {}
      : { description: REQUIREMENTS[route.access], security: [{ sesion: [] }] }),
    ...(params.length ? { parameters: params } : {}),
    ...(route.body
      ? {
          requestBody: {
            required: true,
            content: { "application/json": { schema: jsonSchema(route.body, "input") } },
          },
        }
      : {}),
    ...(route.rawBody
      ? {
          requestBody: {
            required: true,
            description: `El archivo, tal cual. Como máximo, ${route.rawBody.limit} bytes.`,
            content: {
              "application/octet-stream": { schema: { type: "string", format: "binary" } },
            },
          },
        }
      : {}),
    responses,
  };
}

export function buildOpenApi(version: string, routes: RouteDefinition[]): JsonObject {
  const paths: Record<string, JsonObject> = {};
  for (const route of routes) {
    const path = openApiPath(route.path);
    paths[path] = { ...paths[path], [route.method]: operation(route) };
  }
  return {
    openapi: "3.1.0",
    info: { title: "API de TolochaTracks", version },
    paths,
    components: {
      schemas: { Error: jsonSchema(errorSchema, "output") },
      securitySchemes: { sesion: { type: "apiKey", in: "cookie", name: COOKIE_NAME } },
    },
  };
}
