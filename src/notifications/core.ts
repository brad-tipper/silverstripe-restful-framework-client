// The pure parts of the notification panel: paths, cache updates and labels.

export type AppNotificationItem = {
  id: string;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationPage = {
  items: AppNotificationItem[];
  unreadCount: number;
  nextCursor: string | null;
};

export type NotificationPages = {
  pages: NotificationPage[];
  pageParams: unknown[];
};

export type NotificationChange =
  | { type: "read"; id: string }
  | { type: "readAll" }
  | { type: "dismiss"; id: string }
  | { type: "dismissAll" };

/**
 * True for a link that stays inside the app. The API already enforces this; it is checked again
 * because the value also arrives in push payloads and is handed straight to the router.
 */
export function isInAppPath(url: unknown): url is string {
  return typeof url === "string" && /^\/(?![/\\])[^\s\\]*$/.test(url);
}

/** Applies a change to the cached pages so the panel responds before the server does. */
export function applyNotificationChange<T extends NotificationPages>(
  data: T,
  change: NotificationChange,
  now: string = new Date().toISOString(),
): T {
  const all = data.pages.flatMap((page) => page.items);
  const target = "id" in change ? all.find((item) => item.id === change.id) : undefined;
  const lost =
    change.type === "readAll" || change.type === "dismissAll"
      ? Number.POSITIVE_INFINITY
      : target && !target.readAt
        ? 1
        : 0;

  const items = (list: AppNotificationItem[]): AppNotificationItem[] => {
    switch (change.type) {
      case "read":
        return list.map((item) =>
          item.id === change.id && !item.readAt ? { ...item, readAt: now } : item,
        );
      case "readAll":
        return list.map((item) => (item.readAt ? item : { ...item, readAt: now }));
      case "dismiss":
        return list.filter((item) => item.id !== change.id);
      case "dismissAll":
        return [];
    }
  };

  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: items(page.items),
      unreadCount: Math.max(0, page.unreadCount - lost),
      nextCursor: change.type === "dismissAll" ? null : page.nextCursor,
    })),
  };
}

/** "Just now", "5 min ago", "3 hr ago", "2 days ago", then the date. */
export function notificationAge(createdAt: string, now: number = Date.now()): string {
  const then = Date.parse(createdAt);
  if (Number.isNaN(then)) return "";
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? "Yesterday" : `${days} days ago`;
  return new Date(then).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** The badge text: nothing at zero, capped so it stays small. */
export function badgeLabel(unreadCount: number): string {
  if (unreadCount <= 0) return "";
  return unreadCount > 99 ? "99+" : String(unreadCount);
}
