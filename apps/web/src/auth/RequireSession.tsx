import { Navigate, Outlet, useLocation } from "react-router-dom";
import { LoadError, Loading } from "../components/ui.tsx";
import { withReturn } from "./returnTo.ts";
import { useSession } from "./session.ts";

/** Decide si se muestra la página, se pide entrar o se exige cambiar la contraseña. */
export function RequireSession({ level }: { level: "session" | "account" | "admin" }) {
  const { data: account, isPending, isError, refetch } = useSession();
  const { pathname, search, hash } = useLocation();
  const from = `${pathname}${search}${hash}`;

  if (isPending) return <Loading />;
  if (isError && account === undefined) {
    return <LoadError message="No se puede comprobar la sesión." retry={() => void refetch()} />;
  }
  if (!account) return <Navigate to={withReturn("/acceso", from)} replace />;
  if (level !== "session" && account.cambioPendiente) {
    return <Navigate to={withReturn("/cambiar-clave", from)} replace />;
  }
  if (level === "admin" && account.rol !== "administrador") {
    return (
      <>
        <h1 className="text-2xl font-bold">Sin permiso</h1>
        <p className="mt-3">No tienes permiso para ver esta página.</p>
      </>
    );
  }
  return <Outlet />;
}
