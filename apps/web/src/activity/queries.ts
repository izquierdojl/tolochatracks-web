import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "../api/client.ts";
import { withParams } from "../tracks/filters.ts";
import type { ActivityEntriesPage, ActivityRoutesPage } from "./types.ts";

type Query = Record<string, string>;

const queryString = (filters: Query) => withParams(new URLSearchParams(), filters);

/** La página no guarda la consulta: cualquier acción la deja anticuada. */
export function useActivity(filters: Query) {
  return useInfiniteQuery({
    queryKey: ["activity", filters],
    queryFn: ({ pageParam }) => {
      const query = queryString(filters);
      if (pageParam) query.set("cursor", pageParam);
      return api<ActivityEntriesPage>(`/registro?${query}`);
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.siguiente ?? undefined,
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
}

export function useEntryRoutes(entryId: number, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["activity-routes", entryId],
    queryFn: ({ pageParam }) =>
      api<ActivityRoutesPage>(
        `/registro/${entryId}/rutas${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`,
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.siguiente ?? undefined,
    enabled,
    gcTime: 0,
    retry: false,
  });
}
