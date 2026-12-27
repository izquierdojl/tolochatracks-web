export function AboutPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Acerca de TolochaTracks</h1>
      <p className="mt-3 max-w-prose">
        Aplicación libre y autoalojada para archivar, consultar y analizar rutas GPS. El nombre viene
        de la sierra de Tolocha.
      </p>
      <p className="mt-3">
        <a href="/api/v1/docs" className="text-brand underline">
          Documentación de la API
        </a>
      </p>
    </>
  );
}
