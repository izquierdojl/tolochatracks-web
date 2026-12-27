import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, reportAccessError } from "../api/client.ts";

export type RouteView = "lista" | "tarjetas" | "calendario";

/** Lo que tiene cualquier cuenta, propia o listada. */
export interface AccountData {
  id: number;
  correo: string;
  nombre: string;
  rol: "persona" | "administrador";
  zonaHoraria: string;
  cambioPendiente: boolean;
}

/** La propia, con lo personal. */
export interface Account extends AccountData {
  vistaRutas: RouteView;
  /** Cuándo se guardó el avatar, o nulo si no hay. */
  avatarEn: string | null;
}

export const SESSION_KEY = ["session"] as const;

/**
 * Las mutaciones que devuelven la cuenta se envían de una en una, para que una
 * respuesta antigua no pise a otra más nueva.
 */
export const ACCOUNT_SCOPE = { id: "account" };

export function useSession() {
  const client = useQueryClient();
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: async () => {
      const { cuenta } = await api<{ cuenta: Account | null }>("/sesion");
      // Había sesión y ya no: se trata igual que un rechazo de la API.
      if (!cuenta && client.getQueryData(SESSION_KEY)) reportAccessError("UNAUTHENTICATED");
      return cuenta;
    },
    retry: false,
  });
}

/** Cambia de cuenta sin dejar en memoria nada de la anterior. */
export function replaceSession(client: QueryClient, account: Account | null): void {
  void client.cancelQueries();
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] });
  client.getMutationCache().clear();
  client.setQueryData(SESSION_KEY, account);
}
