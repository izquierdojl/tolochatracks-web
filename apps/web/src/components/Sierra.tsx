/** La sierra de Tolocha y sus pinos, con los colores del tema. */
const pines = [
  { x: 60, y: 150, s: 1.1 },
  { x: 95, y: 158, s: 0.8 },
  { x: 130, y: 162, s: 1 },
  { x: 430, y: 160, s: 0.9 },
  { x: 500, y: 152, s: 1.2 },
  { x: 540, y: 163, s: 0.8 },
  { x: 720, y: 158, s: 1 },
  { x: 755, y: 150, s: 1.15 },
];

export function Sierra() {
  return (
    <svg
      viewBox="0 0 800 200"
      preserveAspectRatio="xMidYMax slice"
      role="img"
      aria-label="Ilustración de la sierra de Tolocha con sus pinos"
      className="h-40 w-full rounded-2xl sm:h-56"
    >
      <defs>
        <linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--art-sky-a)" />
          <stop offset="1" stopColor="var(--art-sky-b)" />
        </linearGradient>
      </defs>
      <rect width="800" height="200" fill="url(#cielo)" />
      <circle cx="640" cy="68" r="22" fill="var(--art-sun)" />
      <path
        d="M0 140 L110 90 L190 115 L320 55 L430 112 L520 88 L660 130 L800 80 V200 H0 Z"
        fill="var(--art-ridge-a)"
      />
      <path
        d="M0 170 L90 135 L210 165 L330 130 L470 170 L610 132 L700 160 L800 140 V200 H0 Z"
        fill="var(--art-ridge-b)"
      />
      {pines.map(({ x, y, s }) => (
        <path
          key={x}
          transform={`translate(${x} ${y}) scale(${s})`}
          d="M0 -34 L10 -18 H5 L14 -4 H8 L18 12 H3 V22 H-3 V12 H-18 L-8 -4 H-14 L-5 -18 H-10 Z"
          fill={s > 1 ? "var(--art-pine-a)" : "var(--art-pine-b)"}
        />
      ))}
    </svg>
  );
}
