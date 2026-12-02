import { describe, expect, it } from "vitest";

import { isBlocking, maintenanceBackAt, maintenanceMessage, type MaintenanceStatus } from "./core";

const off: MaintenanceStatus = { active: false, blocked: false, mode: "fullscreen" };

describe("isBlocking", () => {
  it("is false until the API is known", () => {
    expect(isBlocking(undefined)).toBe(false);
    expect(isBlocking(null)).toBe(false);
  });

  it("needs maintenance on and aimed at this person", () => {
    expect(isBlocking(off)).toBe(false);
    expect(isBlocking({ ...off, active: true })).toBe(false);
    expect(isBlocking({ ...off, blocked: true })).toBe(false);
    expect(isBlocking({ ...off, active: true, blocked: true })).toBe(true);
  });
});

describe("maintenanceMessage", () => {
  const on = { ...off, active: true, blocked: true };

  it("uses the CMS text", () => {
    expect(maintenanceMessage({ ...on, messageText: "  Back at 5pm.  " })).toBe("Back at 5pm.");
  });

  it("falls back to the chosen page's title, then a standard line", () => {
    expect(maintenanceMessage({ ...on, pageTitle: "Coming soon" })).toBe("Coming soon");
    expect(maintenanceMessage(on)).toMatch(/down for maintenance/i);
  });
});

describe("maintenanceBackAt", () => {
  const now = new Date("2026-12-03T00:00:00Z");
  const on = { ...off, active: true, blocked: true };

  it("is null without an end, or once the end has passed", () => {
    expect(maintenanceBackAt(on, now)).toBeNull();
    expect(maintenanceBackAt({ ...on, endsAt: "2026-12-02T00:00:00Z" }, now)).toBeNull();
    expect(maintenanceBackAt({ ...on, endsAt: "not a date" }, now)).toBeNull();
  });

  it("names the time when the end is ahead", () => {
    expect(maintenanceBackAt({ ...on, endsAt: "2026-12-04T09:00:00Z" }, now, "en-NZ")).toMatch(/^Back around /);
  });
});
