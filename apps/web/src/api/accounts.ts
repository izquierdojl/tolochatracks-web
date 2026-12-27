import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AccountData } from "../auth/session.ts";
import { api } from "./client.ts";

export interface ListedAccount extends AccountData {
  activa: boolean;
  creadaEn: string;
  ultimoAccesoEn: string | null;
}

const KEY = ["accounts"];

export function useAccounts() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await api<{ cuentas: ListedAccount[] }>("/cuentas")).cuentas,
    retry: false,
  });
}

/** Tras cualquier cambio, también si falla, se vuelve a pedir el listado. */
export function useAccountAction<Input, Result>(
  action: (input: Input) => Promise<Result>,
  onSuccess: (result: Result) => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: action,
    // La respuesta puede llevar una contraseña temporal: no se conserva.
    gcTime: 0,
    onSuccess,
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}
