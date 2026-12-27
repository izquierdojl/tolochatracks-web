import { Sierra } from "../components/Sierra.tsx";

const features = [
  {
    title: "Tus rutas, en tu servidor",
    text: "Un sitio propio donde archivar los recorridos GPS, sin telemetría ni servicios ajenos.",
  },
  {
    title: "Compañera de la app",
    text: "Pensada para las rutas que graba TolochaTracks en el móvil, en JSON y GPX.",
  },
  {
    title: "En construcción",
    text: "Ya puedes importar tus rutas y consultarlas en lista, en calendario y sobre el mapa. La edición y las estadísticas llegarán en próximas versiones.",
  },
];

export function HomePage() {
  return (
    <>
      <Sierra />
      <h1 className="mt-6 text-2xl font-bold sm:text-3xl">Archiva y analiza tus rutas</h1>
      <p className="mt-2 max-w-prose text-muted">
        TolochaTracks guarda tus caminatas y pedaladas para que puedas consultarlas cuando quieras.
      </p>
      <ul className="mt-6 grid gap-4 md:grid-cols-3">
        {features.map(({ title, text }) => (
          <li key={title} className="rounded-xl border border-line bg-surface-raised p-4">
            <h2 className="font-semibold text-brand">{title}</h2>
            <p className="mt-1 text-sm">{text}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
