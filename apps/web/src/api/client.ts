/** Único punto que habla con la API e interpreta sus errores. */

const TIMEOUT_MS = 30_000;

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;
  readonly details: ApiErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    fields: Record<string, string> = {},
    details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }
}

/** Errores de cada campo, para asociarlos a su control. */
export const fieldErrors = (error: unknown) => (error instanceof ApiError ? error.fields : {});

type Listener = (code: string) => void;
let listener: Listener | undefined;

/** Avisa de los errores que cambian lo que la persona puede ver. */
export function onAccessError(next: Listener): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = undefined;
  };
}

export const reportAccessError = (code: string) => listener?.(code);

const ACCESS_CODES = new Set(["UNAUTHENTICATED", "FORBIDDEN", "PASSWORD_CHANGE_REQUIRED"]);

interface ErrorBody {
  error?: { code?: string; message?: string; details?: { field: string; message: string }[] };
}

async function send(path: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(`/api/v1${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "No se puede conectar con el servicio");
  }
}

/** El error que explica una respuesta que no sirve. */
function failure(response: Response, body: unknown): ApiError {
  const { error } = (body ?? {}) as ErrorBody;
  // Sin el formato de la API, lo ha rechazado un proxy antes de llegar a ella.
  if (response.status === 413 && !error?.code) {
    return new ApiError(
      413,
      "PROXY_TOO_LARGE",
      "El servidor no admite archivos tan grandes. Si usa un proxy, hay que subir su límite",
    );
  }
  const code = error?.code ?? "UNKNOWN_ERROR";
  if (ACCESS_CODES.has(code)) reportAccessError(code);
  const details = error?.details ?? [];
  return new ApiError(
    response.status,
    code,
    error?.message ?? "El servicio no ha respondido como se esperaba",
    Object.fromEntries(details.map((d) => [d.field, d.message])),
    details,
  );
}

export async function api<T = void>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    timeoutMs?: number;
    headers?: Record<string, string>;
  } = {},
): Promise<T> {
  const { body: sent } = options;
  const headers: Record<string, string> = {};
  if (sent !== undefined) {
    headers["Content-Type"] = sent instanceof Blob ? "application/octet-stream" : "application/json";
  }
  Object.assign(headers, options.headers ?? {});
  const request: RequestInit = {
    method: options.method ?? "GET",
    ...(Object.keys(headers).length ? { headers } : {}),
    ...(sent === undefined
      ? {}
      : { body: sent instanceof Blob ? sent : JSON.stringify(sent) }),
  };
  const response = await send(path, request, options.timeoutMs ?? TIMEOUT_MS);
  if (response.status === 204) return undefined as T;

  const body = (await response.json().catch(() => undefined)) as unknown;
  if (response.ok && body !== undefined) return body as T;
  throw failure(response, body);
}

/** Una ruta grande tarda en prepararse y en llegar. */
const FILE_TIMEOUT_MS = 5 * 60_000;

/** Un archivo adjunto y el nombre que le da la API. */
export async function apiFile(path: string): Promise<{ blob: Blob; name: string }> {
  const response = await send(path, {}, FILE_TIMEOUT_MS);
  if (!response.ok) throw failure(response, await response.json().catch(() => undefined));
  const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1];
  try {
    return { blob: await response.blob(), name: name ?? "ruta" };
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "La descarga se ha interrumpido");
  }
}
