import { z } from "zod";

type Issue = Parameters<z.core.$ZodErrorMap>[0];

const TYPES: Record<string, string> = {
  string: "un texto",
  number: "un número",
  int: "un número entero",
  boolean: "verdadero o falso",
  array: "una lista",
  object: "un objeto",
  date: "una fecha",
};

const FORMATS: Record<string, string> = {
  email: "Debe ser un correo electrónico válido",
  url: "Debe ser una dirección web válida",
  uuid: "Debe ser un identificador válido",
  datetime: "Debe ser una fecha y hora ISO 8601 válida",
  date: "Debe ser una fecha válida con el formato AAAA-MM-DD",
};

const UNITS: Record<string, [one: string, many: string]> = {
  string: ["carácter", "caracteres"],
  array: ["elemento", "elementos"],
  set: ["elemento", "elementos"],
};

const quote = (value: unknown) => `«${String(value)}»`;

function limit(origin: string, value: number | bigint, edge: "min" | "max", inclusive = true) {
  const unit = UNITS[origin];
  if (unit) {
    if (edge === "min" && Number(value) === 1) return "No puede estar vacío";
    const count = `${value} ${Number(value) === 1 ? unit[0] : unit[1]}`;
    return `Debe tener ${edge === "min" ? "al menos" : "como máximo"} ${count}`;
  }
  if (origin !== "number" && origin !== "int" && origin !== "bigint") return undefined;
  if (inclusive) return `Debe ser ${edge === "min" ? "mayor" : "menor"} o igual que ${value}`;
  return `Debe ser ${edge === "min" ? "mayor" : "menor"} que ${value}`;
}

function describe(issue: Issue): string | undefined {
  switch (issue.code) {
    case "invalid_type": {
      if (issue.input === undefined) return "Es obligatorio";
      const type = TYPES[issue.expected];
      return type && `Debe ser ${type}`;
    }
    case "too_small":
      return limit(issue.origin, issue.minimum, "min", issue.inclusive);
    case "too_big":
      return limit(issue.origin, issue.maximum, "max", issue.inclusive);
    case "invalid_format":
      return FORMATS[issue.format];
    case "invalid_value":
      if (issue.input === undefined) return "Es obligatorio";
      return `Debe ser uno de estos valores: ${issue.values.map(quote).join(", ")}`;
    case "unrecognized_keys":
      return `Campos no admitidos: ${issue.keys.map(quote).join(", ")}`;
    default:
      return undefined;
  }
}

const fallback = z.locales.es().localeError;

/** Mensajes en español. Lo no previsto usa la traducción que incluye Zod. */
export const spanishMessages: z.core.$ZodErrorMap = (issue) => describe(issue) ?? fallback(issue);
