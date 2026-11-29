import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { unwrap } from "../api/errors";
import {
  applyNotificationChange,
  type NotificationChange,
  type NotificationPage,
  type NotificationPages,
} from "./core";

type SdkResult = Promise<{ data?: unknown; error?: unknown; response?: Response }>;

/** The operations of the app's generated SDK that the panel uses. */
export type NotificationApi = {
  listNotifications: (options?: { query?: { before?: string } }) => SdkResult;
  markNotificationRead: (options: { path: { id: string } }) => SdkResult;
  markAllNotificationsRead: () => SdkResult;
  dismissNotification: (options: { path: { id: string } }) => SdkResult;
  dismissAllNotifications: () => SdkResult;
};

export const notificationsQueryKey = ["app-notifications"] as const;

/**
 * Hooks for the in-app notification panel, bound to the app's SDK:
 * `export const { useNotifications } = createNotificationHooks(api);`
 */
export function createNotificationHooks(api: NotificationApi) {
  /** @param userId the signed-in user's id; the panel stays idle without one. */
  function useNotifications(userId: string | null | undefined) {
    const queryClient = useQueryClient();
    const queryKey = [...notificationsQueryKey, userId ?? ""] as const;

    const query = useInfiniteQuery({
      queryKey,
      enabled: Boolean(userId),
      initialPageParam: "",
      queryFn: async ({ pageParam }) =>
        (await unwrap(
          api.listNotifications(pageParam ? { query: { before: pageParam } } : {}),
        )) as NotificationPage,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
      // New ones also arrive by refetching when a push lands or the app comes to the front.
      staleTime: 30_000,
      refetchInterval: 60_000,
      refetchOnMount: "always",
    });

    const change = useMutation({
      mutationFn: async (input: NotificationChange) => {
        switch (input.type) {
          case "read":
            return unwrap(api.markNotificationRead({ path: { id: input.id } }));
          case "readAll":
            return unwrap(api.markAllNotificationsRead());
          case "dismiss":
            return unwrap(api.dismissNotification({ path: { id: input.id } }));
          case "dismissAll":
            return unwrap(api.dismissAllNotifications());
        }
      },
      onMutate: async (input) => {
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<NotificationPages>(queryKey, (data) =>
          data ? applyNotificationChange(data, input) : data,
        );
      },
      // On success this confirms the change; on failure it puts the real state back.
      onSettled: () => queryClient.invalidateQueries({ queryKey }),
    });

    const pages = query.data?.pages ?? [];
    return {
      items: pages.flatMap((page) => page.items),
      unreadCount: pages[0]?.unreadCount ?? 0,
      /** False until the server has answered once. */
      loaded: query.data !== undefined,
      loading: query.isLoading,
      error: change.error ?? query.error,
      hasMore: query.hasNextPage,
      loadingMore: query.isFetchingNextPage,
      loadMore: () => void query.fetchNextPage(),
      refetch: () => void query.refetch(),
      markRead: (id: string) => change.mutate({ type: "read", id }),
      markAllRead: () => change.mutate({ type: "readAll" }),
      dismiss: (id: string) => change.mutate({ type: "dismiss", id }),
      dismissAll: () => change.mutate({ type: "dismissAll" }),
    };
  }

  return { useNotifications };
}
