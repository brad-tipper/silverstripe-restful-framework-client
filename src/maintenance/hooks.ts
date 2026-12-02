import { useQuery } from "@tanstack/react-query";

import { unwrap } from "../api/errors";
import { maintenanceQueryKey, type MaintenanceStatus } from "./core";

type SdkResult = Promise<{ data?: unknown; error?: unknown; response?: Response }>;

/** The operation of the app's generated SDK that the hook uses. */
export type MaintenanceApi = {
  getMaintenance: () => SdkResult;
};

/**
 * Hooks for maintenance mode, bound to the app's SDK:
 * `export const { useMaintenance } = createMaintenanceHooks(api);`
 */
export function createMaintenanceHooks(api: MaintenanceApi) {
  /**
   * The maintenance status for whoever is using the app.
   *
   * @param userId the signed-in user's id, or null when signed out. The key changes with it, so signing in
   *   or out asks again: the CMS can aim maintenance at signed-in or signed-out people only.
   * @returns `undefined` until the API has answered once. A failed check (offline, server down) keeps the last
   *   answer, so a flaky connection never raises or drops the cover on its own.
   */
  function useMaintenance(userId: string | null | undefined): MaintenanceStatus | undefined {
    const query = useQuery({
      queryKey: [...maintenanceQueryKey, userId ?? ""] as const,
      queryFn: async () => (await unwrap(api.getMaintenance())) as MaintenanceStatus,
      staleTime: 0,
      refetchInterval: 60_000,
      refetchOnMount: "always",
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: false,
    });
    return query.data;
  }

  return { useMaintenance };
}
