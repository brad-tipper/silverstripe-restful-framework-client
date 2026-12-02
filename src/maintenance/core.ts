/** What `GET /api/v1/maintenance` returns. */
export type MaintenanceStatus = {
  /** Maintenance is on right now (switched on, and inside its dates). */
  active: boolean;
  /** It applies to the person asking: signed-out, signed-in or everyone, as set in the CMS. */
  blocked: boolean;
  /** The API always says `fullscreen` for apps; the website's notice bar is not sent here. */
  mode: "fullscreen" | "notice-bar";
  messageHtml?: string | null;
  messageText?: string | null;
  pageTitle?: string | null;
  pageUrl?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
};

export const maintenanceQueryKey = ["app-maintenance"] as const;

const FALLBACK_MESSAGE = "We are down for maintenance. Please try again soon.";

/** True when the app should be covered: maintenance is on and it applies to this person. */
export function isBlocking(status: MaintenanceStatus | null | undefined): status is MaintenanceStatus {
  return Boolean(status?.active && status.blocked);
}

/** The message to show, as plain text. */
export function maintenanceMessage(status: MaintenanceStatus): string {
  const text = status.messageText?.trim();
  if (text) {
    return text;
  }
  if (status.pageTitle) {
    return `${status.pageTitle}`;
  }
  return FALLBACK_MESSAGE;
}

/**
 * "Back around Thu, 4 Dec, 9:00 am" when the CMS gave an end time still in the future, otherwise null.
 * Uses the person's own time zone and locale.
 */
export function maintenanceBackAt(
  status: MaintenanceStatus,
  now: Date = new Date(),
  locale?: string,
): string | null {
  if (!status.endsAt) {
    return null;
  }
  const end = new Date(status.endsAt);
  if (Number.isNaN(end.getTime()) || end.getTime() <= now.getTime()) {
    return null;
  }
  const when = end.toLocaleString(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
  return `Back around ${when}`;
}
