import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, reportAccessError } from "../api/client.ts";

export interface Account {
  id: number;
  correo: string;
  nombre: string;
  rol: "persona" | "administrador";
  zonaHoraria: string;
  cambioPendiente: boolean;
}

export const SESSION_KEY = ["session"] as const;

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
