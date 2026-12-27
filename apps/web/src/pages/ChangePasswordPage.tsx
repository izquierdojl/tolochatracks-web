import { Navigate, useSearchParams } from "react-router-dom";
import { safeReturn } from "../auth/returnTo.ts";
import { useSession } from "../auth/session.ts";
import { PasswordForm } from "../components/PasswordForm.tsx";

/** Cambio obligatorio: al guardar se continúa a la página pedida. */
export function ChangePasswordPage() {
  const { data: account } = useSession();
  const [params] = useSearchParams();
  if (!account) return null;
  if (!account.cambioPendiente) {
    return <Navigate to={safeReturn(params.get("volver"), window.location.origin)} replace />;
  }
  return (
    <>
      <h1 className="text-2xl font-bold">Elige una contraseña nueva</h1>
      <p className="mt-2 mb-4 max-w-prose">
        La contraseña actual es temporal. Antes de continuar tienes que cambiarla.
      </p>
      <PasswordForm account={account} />
    </>
  );
}
