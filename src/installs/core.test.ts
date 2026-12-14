import { describe, expect, it } from "vitest";

import { createInstallReporter, type AppInstallBody, type UpdatesModule } from "./core";

function setup({ platform = "ios", updates = null as UpdatesModule | null } = {}) {
  const sent: AppInstallBody[] = [];
  const stored = new Map<string, string>();
  const state = { time: 1_000_000, build: "14", fail: false };
  const reporter = createInstallReporter({
    platform,
    updates,
    now: () => state.time,
    device: {
      getUniqueId: async () => "device-1",
      getVersion: () => "1.2.0",
      getBuildNumber: () => state.build,
      getSystemVersion: () => "18.2",
    },
    api: {
      recordAppInstall: async ({ body }) => {
        if (state.fail) return { error: { status: 500 }, response: new Response(null, { status: 500 }) };
        sent.push(body);
        return { data: { ok: true } };
      },
    },
    storage: {
      getItem: async (key) => stored.get(key) ?? null,
      setItem: async (key, value) => void stored.set(key, value),
      removeItem: async (key) => void stored.delete(key),
    },
  });
  return { reporter, sent, state };
}

describe("install reporter", () => {
  it("sends once, then again only after a day", async () => {
    const { reporter, sent, state } = setup();
    await Promise.all([reporter.report("a"), reporter.report("a")]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ deviceId: "device-1", appVersion: "1.2.0", buildNumber: "14", updateId: null });

    state.time += 24 * 60 * 60 * 1000;
    await reporter.report("a");
    expect(sent).toHaveLength(2);
  });

  it("sends straight away for a new build or another user", async () => {
    const { reporter, sent, state } = setup();
    await reporter.report("a");
    state.build = "15";
    await reporter.report("a");
    await reporter.report("b");
    expect(sent).toHaveLength(3);
  });

  it("tries again after a failure", async () => {
    const { reporter, sent, state } = setup();
    state.fail = true;
    await expect(reporter.report("a")).rejects.toThrow();
    state.fail = false;
    await reporter.report("a");
    expect(sent).toHaveLength(1);
  });

  it("names the over-the-air update, not the code the build shipped with", async () => {
    const createdAt = new Date("2026-12-14T01:02:03Z");
    const updated = setup({ updates: { updateId: "abc", createdAt, isEmbeddedLaunch: false } });
    await updated.reporter.report("a");
    expect(updated.sent[0]).toMatchObject({ updateId: "abc", updatePublishedAt: "2026-12-14T01:02:03.000Z" });

    const embedded = setup({ updates: { updateId: "abc", createdAt, isEmbeddedLaunch: true } });
    await embedded.reporter.report("a");
    expect(embedded.sent[0]).toMatchObject({ updateId: null, updatePublishedAt: null });
  });

  it("does nothing on web", async () => {
    const { reporter, sent } = setup({ platform: "web" });
    await reporter.report("a");
    expect(reporter.supported).toBe(false);
    expect(sent).toHaveLength(0);
  });
});
