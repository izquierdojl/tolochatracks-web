import { Navigate } from "react-router-dom";
import { Loading } from "../components/ui.tsx";
import { useSession } from "./session.ts";

/** «Acerca de» es una sección de «Configuración», que solo existe con sesión. */
export function AboutRedirect() {
  const { data: account, isPending } = useSession();
  if (isPending) return <Loading />;
  return <Navigate to={account ? "/configuracion#acerca" : "/"} replace />;
}
