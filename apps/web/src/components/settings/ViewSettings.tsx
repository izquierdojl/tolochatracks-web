import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/client.ts";
import { ACCOUNT_SCOPE, type Account, type RouteView, SESSION_KEY } from "../../auth/session.ts";
import { Choice } from "../tracks/Choice.tsx";
import { FormError } from "../ui.tsx";

const OPTIONS: [RouteView, string][] = [
  ["lista", "Lista"],
  ["tarjetas", "Tarjetas"],
  ["calendario", "Calendario"],
];

/** Se guarda al elegirla. Si falla, vuelve a quedar marcada la anterior. */
export function ViewSettings({ account }: { account: Account }) {
  const client = useQueryClient();
  const save = useMutation({
    scope: ACCOUNT_SCOPE,
    // Sin conexión se intenta igual, para que se vea el error en vez de quedar en espera.
    networkMode: "always",
    mutationFn: (vistaRutas: RouteView) =>
      api<{ cuenta: Account }>("/cuenta", { method: "PATCH", body: { vistaRutas } }),
    onSuccess: ({ cuenta }) => client.setQueryData(SESSION_KEY, cuenta),
  });
  return (
    <div className="max-w-md space-y-3">
      <p>Vista con la que se abre el historial.</p>
      <div className="w-fit">
        <Choice
          legend="Vista por defecto del historial"
          name="vista-por-defecto"
          options={OPTIONS}
          value={save.isPending ? save.variables : account.vistaRutas}
          onChange={(view) => save.mutate(view)}
        />
      </div>
      <FormError error={save.error} />
      {save.isSuccess && <p role="status">Vista guardada.</p>}
    </div>
  );
}
