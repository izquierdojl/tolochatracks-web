import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useHealth } from "../../api/health.ts";

export function AboutSection() {
  const { data: version, isError } = useHealth();
  const { hash, key } = useLocation();
  const title = useRef<HTMLHeadingElement>(null);

  // El enrutador no se desplaza solo hasta un ancla.
  useEffect(() => {
    if (hash !== "#acerca") return;
    title.current?.scrollIntoView();
    title.current?.focus();
  }, [hash, key]);

  return (
    <section aria-labelledby="acerca">
      <h2 id="acerca" ref={title} tabIndex={-1} className="mt-8 mb-3 text-lg font-semibold">
        Acerca de
      </h2>
      <p className="max-w-prose">
        TolochaTracks es una aplicación libre y autoalojada para archivar, consultar y analizar rutas
        GPS. El nombre viene de la sierra de Tolocha.
      </p>
      <p className="mt-3">
        <span className="font-semibold">Versión:</span>{" "}
        {version || (isError || version === "" ? "no disponible" : "consultando…")}
      </p>
      <p className="mt-3">
        <a href="/api/v1/docs" className="text-brand underline">
          Documentación de la API
        </a>
      </p>
    </section>
  );
}
