import { useQuery } from "@tanstack/react-query";

const TIMEOUT_MS = 8000;

/** TanStack Query trata `undefined` como error: hay que devolver algún valor. */
async function fetchHealth(): Promise<true> {
  const res = await fetch("/api/v1/health", { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body = (await res.json().catch(() => undefined)) as { status?: unknown } | undefined;
  if (body?.status === "degraded") throw new ServiceError("degraded");
  if (!res.ok || body?.status !== "ok") throw new ServiceError("unreachable");
  return true;
}

export class ServiceError extends Error {
  readonly reason: "degraded" | "unreachable";

  constructor(reason: ServiceError["reason"]) {
    super(reason);
    this.reason = reason;
  }
}

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    retry: false,
    // Sin conexión también hay que intentarlo para poder avisar.
    networkMode: "always",
  });
}
