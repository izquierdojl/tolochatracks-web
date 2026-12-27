import { lazy, Suspense, useEffect, useRef } from "react";
import { Navigate } from "react-router-dom";
import { useHealth } from "../api/health.ts";
import { withReturn } from "../auth/returnTo.ts";
import { useSession } from "../auth/session.ts";
import { LoadError, Loading } from "../components/ui.tsx";
import { WelcomePage } from "./WelcomePage.tsx";

// Aparte, para que las gráficas no pesen en la presentación.
const OverviewPage = lazy(async () => ({
  default: (await import("./OverviewPage.tsx")).OverviewPage,
}));

/** El panel con la sesión iniciada; sin ella, la presentación. */
export function HomePage() {
  const { data: account, isPending, isError, refetch } = useSession();
  const { dataUpdatedAt, isSuccess: healthy } = useHealth();
  const unknown = isError && account === undefined;
  const seen = useRef(dataUpdatedAt);

  // Al recuperarse el servicio se vuelve a preguntar si había sesión.
  useEffect(() => {
    if (seen.current === dataUpdatedAt) return;
    seen.current = dataUpdatedAt;
    if (unknown) void refetch();
  }, [dataUpdatedAt, unknown, refetch]);

  if (isPending) return <Loading />;
  if (!account) {
    return (
      <>
        {/* Con todo el servicio caído ya avisa `ServiceNotice`, con su propio «Reintentar». */}
        {unknown && healthy && (
          <div className="mb-4">
            <LoadError message="No se puede comprobar la sesión." retry={() => void refetch()} />
          </div>
        )}
        <WelcomePage />
      </>
    );
  }
  if (account.cambioPendiente) return <Navigate to={withReturn("/cambiar-clave", "/")} replace />;
  return (
    <Suspense fallback={<Loading />}>
      <OverviewPage account={account} />
    </Suspense>
  );
}
