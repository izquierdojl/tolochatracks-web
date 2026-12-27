import { TriangleAlert } from "lucide-react";
import { ServiceError, useHealth } from "../api/health.ts";

export function ServiceNotice() {
  const { error, isError, isFetching, refetch } = useHealth();
  if (!isError) return null;

  const degraded = error instanceof ServiceError && error.reason === "degraded";
  return (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border-2 border-brand bg-surface-raised p-4"
    >
      <TriangleAlert aria-hidden="true" className="size-5 shrink-0 text-brand" />
      <p className="min-w-0 flex-1 basis-48">
        {degraded
          ? "El servicio está degradado: no puede acceder a los datos."
          : "No se puede conectar con el servicio."}
      </p>
      <button
        type="button"
        onClick={() => void refetch()}
        aria-disabled={isFetching}
        className="cursor-pointer rounded-lg bg-brand px-4 py-2 font-semibold text-on-brand"
      >
        Reintentar
      </button>
    </div>
  );
}
