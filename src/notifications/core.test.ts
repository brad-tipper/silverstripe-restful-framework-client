import { describe, expect, it } from "vitest";

import {
  applyNotificationChange,
  badgeLabel,
  isInAppPath,
  notificationAge,
  type AppNotificationItem,
  type NotificationPages,
} from "./core";

const item = (id: string, readAt: string | null = null): AppNotificationItem => ({
  id,
  kind: "test",
  title: id,
  body: "",
  url: null,
  readAt,
  createdAt: "2026-01-01T00:00:00+00:00",
});

const data = (): NotificationPages => ({
  pages: [
    { items: [item("a"), item("b", "2026-01-01T00:00:00+00:00")], unreadCount: 2, nextCursor: "b" },
    { items: [item("c")], unreadCount: 2, nextCursor: null },
  ],
  pageParams: ["", "b"],
});

const ids = (value: NotificationPages) => value.pages.flatMap((page) => page.items).map((i) => i.id);

describe("applyNotificationChange", () => {
  it("marks one read and lowers the count once", () => {
    const once = applyNotificationChange(data(), { type: "read", id: "c" }, "now");
    expect(once.pages[1]!.items[0]!.readAt).toBe("now");
    expect(once.pages[0]!.unreadCount).toBe(1);
    expect(applyNotificationChange(once, { type: "read", id: "c" }).pages[0]!.unreadCount).toBe(1);
  });

  it("leaves the count alone when dismissing something already read", () => {
    const next = applyNotificationChange(data(), { type: "dismiss", id: "b" });
    expect(ids(next)).toEqual(["a", "c"]);
    expect(next.pages[0]!.unreadCount).toBe(2);
  });

  it("lowers the count when dismissing something unread", () => {
    expect(applyNotificationChange(data(), { type: "dismiss", id: "a" }).pages[0]!.unreadCount).toBe(1);
  });

  it("reads all", () => {
    const next = applyNotificationChange(data(), { type: "readAll" });
    expect(next.pages[0]!.unreadCount).toBe(0);
    expect(next.pages.flatMap((page) => page.items).every((i) => i.readAt)).toBe(true);
  });

  it("dismisses all, including the cursor", () => {
    const next = applyNotificationChange(data(), { type: "dismissAll" });
    expect(ids(next)).toEqual([]);
    expect(next.pages.map((page) => page.nextCursor)).toEqual([null, null]);
  });
});

describe("isInAppPath", () => {
  it.each(["/", "/support/1", "/invitations?token=a"])("allows %s", (url) => {
    expect(isInAppPath(url)).toBe(true);
  });
  it.each(["https://a.example", "//a.example", "/\\a.example", "javascript:1", "a", "/a b", "", null, 4])(
    "refuses %s",
    (url) => {
      expect(isInAppPath(url)).toBe(false);
    },
  );
});

describe("labels", () => {
  const now = Date.parse("2026-03-10T12:00:00Z");
  it("describes age", () => {
    expect(notificationAge("2026-03-10T11:59:40Z", now)).toBe("Just now");
    expect(notificationAge("2026-03-10T11:55:00Z", now)).toBe("5 min ago");
    expect(notificationAge("2026-03-10T09:00:00Z", now)).toBe("3 hr ago");
    expect(notificationAge("2026-03-09T11:00:00Z", now)).toBe("Yesterday");
    expect(notificationAge("2026-03-07T12:00:00Z", now)).toBe("3 days ago");
    expect(notificationAge("nonsense", now)).toBe("");
  });
  it("caps the badge", () => {
    expect([badgeLabel(0), badgeLabel(7), badgeLabel(250)]).toEqual(["", "7", "99+"]);
  });
});
