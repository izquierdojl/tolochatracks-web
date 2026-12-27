import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Página no encontrada</h1>
      <p className="mt-3">La dirección que has abierto no existe.</p>
      <p className="mt-3">
        <Link to="/" className="text-brand underline">
          Volver al inicio
        </Link>
      </p>
    </>
  );
}
