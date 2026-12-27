import { Link, useSearchParams } from "react-router-dom";
import { withParams } from "../../tracks/filters.ts";
import { viewTab } from "../ui.tsx";

type Changes = Record<string, string | undefined>;

/** Los enlaces «Mes» y «Año» del calendario, con lo que cambia cada uno en la dirección. */
export function CalendarTabs({
  current,
  month,
  year,
}: {
  current: "mes" | "anual";
  month: Changes;
  year: Changes;
}) {
  const [params] = useSearchParams();
  const to = (changes: Changes) => `?${withParams(params, changes)}`;
  return (
    <nav
      aria-label="Calendario"
      className="mt-4 flex w-fit rounded-lg border border-line-strong p-0.5"
    >
      <Link to={to(month)} className={viewTab} aria-current={current === "mes" ? "page" : undefined}>
        Mes
      </Link>
      <Link to={to(year)} className={viewTab} aria-current={current === "anual" ? "page" : undefined}>
        Año
      </Link>
    </nav>
  );
}
