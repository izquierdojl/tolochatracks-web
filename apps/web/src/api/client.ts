/** Único punto que habla con la API e interpreta sus errores. */
const TIMEOUT_MS = 30_000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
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

export async function api<T = void>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {},
): Promise<T> {
  const { body: sent } = options;
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method: options.method ?? "GET",
      signal: AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS),
      ...(sent === undefined
        ? {}
        : sent instanceof Blob
          ? // Un archivo viaja tal cual.
            { headers: { "Content-Type": "application/octet-stream" }, body: sent }
          : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(sent) }),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "No se puede conectar con el servicio");
  }
  if (response.status === 204) return undefined as T;

  const body = (await response.json().catch(() => undefined)) as unknown;
  if (response.ok && body !== undefined) return body as T;

  const { error } = (body ?? {}) as ErrorBody;
  // Sin el formato de la API, lo ha rechazado un proxy antes de llegar a ella.
  if (response.status === 413 && !error?.code) {
    throw new ApiError(
      413,
      "PROXY_TOO_LARGE",
      "El servidor no admite archivos tan grandes. Si usa un proxy, hay que subir su límite",
    );
  }
  const code = error?.code ?? "UNKNOWN_ERROR";
  if (ACCESS_CODES.has(code)) reportAccessError(code);
  throw new ApiError(
    response.status,
    code,
    error?.message ?? "El servicio no ha respondido como se esperaba",
    Object.fromEntries((error?.details ?? []).map((d) => [d.field, d.message])),
  );
}
