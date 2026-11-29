import { describe, expect, it } from "vitest";

import { createPushController, type ExpoNotificationsModule, type PushTap } from "./controller";

function setup(initial: { status: string; canAskAgain?: boolean }, platform = "ios") {
  const calls: string[] = [];
  const store = new Map<string, string>();
  let permission = initial;
  let last: unknown = null;
  let tapListener: ((response: unknown) => void) | undefined;
  let offline = false;

  const notifications: ExpoNotificationsModule = {
    getPermissionsAsync: async () => permission,
    requestPermissionsAsync: async () => {
      calls.push("prompt");
      permission = { status: "granted" };
      return permission;
    },
    getExpoPushTokenAsync: async () => ({ data: "ExponentPushToken[1]" }),
    unregisterForNotificationsAsync: async () => void calls.push("native-unregister"),
    setNotificationChannelAsync: async () => calls.push("channel"),
    setNotificationHandler: () => undefined,
    setBadgeCountAsync: async () => true,
    addNotificationReceivedListener: () => ({ remove: () => undefined }),
    addNotificationResponseReceivedListener: (listener) => {
      tapListener = listener;
      return { remove: () => undefined };
    },
    getLastNotificationResponseAsync: async () => last,
    clearLastNotificationResponseAsync: async () => {
      last = null;
    },
    AndroidImportance: { DEFAULT: 3 },
  };

  const controller = createPushController({
    key: "test",
    platform,
    notifications,
    storage: {
      getItem: async (key) => store.get(key) ?? null,
      setItem: async (key, value) => void store.set(key, value),
      removeItem: async (key) => void store.delete(key),
    },
    api: {
      registerDevicePushToken: async () => {
        calls.push("register");
        return { data: { ok: true } };
      },
      unregisterDevicePushToken: async () => {
        calls.push("unregister");
        if (offline) throw new Error("offline");
        return { data: { ok: true } };
      },
    },
  });

  return {
    controller,
    calls,
    store,
    setPermission: (next: { status: string; canAskAgain?: boolean }) => (permission = next),
    setOffline: () => (offline = true),
    launchWith: (response: unknown) => (last = response),
    tap: (response: unknown) => tapListener?.(response),
  };
}

const response = (identifier: string, data: unknown) => ({
  notification: { request: { identifier, content: { data } } },
});

describe("push controller", () => {
  it("never prompts on sync", async () => {
    const t = setup({ status: "undetermined" });
    expect(await t.controller.sync()).toBe("off");
    expect(t.calls).toEqual([]);
  });

  it("registers silently when already allowed", async () => {
    const t = setup({ status: "granted" });
    expect(await t.controller.sync()).toBe("on");
    expect(t.calls).toEqual(["register"]);
  });

  it("prompts only from enable", async () => {
    const t = setup({ status: "undetermined" });
    expect(await t.controller.enable()).toBe("on");
    expect(t.calls).toEqual(["prompt", "register"]);
  });

  it("creates the Android channel before prompting", async () => {
    const t = setup({ status: "undetermined" }, "android");
    await t.controller.enable();
    expect(t.calls.slice(0, 2)).toEqual(["channel", "prompt"]);
  });

  it("reports a refusal it cannot ask about again", async () => {
    const t = setup({ status: "denied", canAskAgain: false });
    expect(await t.controller.enable()).toBe("blocked");
    expect(t.calls).toEqual([]);
  });

  it("stays off after disable, until enabled again", async () => {
    const t = setup({ status: "granted" });
    await t.controller.sync();
    expect(await t.controller.disable()).toBe("off");
    expect(await t.controller.sync()).toBe("off");
    expect(await t.controller.enable()).toBe("on");
    expect(t.calls).toEqual(["register", "unregister", "register"]);
  });

  it("unregisters when the permission is withdrawn", async () => {
    const t = setup({ status: "granted" });
    await t.controller.sync();
    t.setPermission({ status: "denied", canAskAgain: false });
    expect(await t.controller.sync()).toBe("blocked");
    expect(t.calls).toEqual(["register", "unregister"]);
  });

  it("stops delivery on release even if the API cannot be reached", async () => {
    const t = setup({ status: "granted" });
    await t.controller.sync();
    t.setOffline();
    await t.controller.release();
    expect(t.calls).toEqual(["register", "unregister", "native-unregister"]);
    expect(t.store.size).toBe(0);
  });

  it("does nothing on release when never registered", async () => {
    const t = setup({ status: "granted" });
    await t.controller.release();
    expect(t.calls).toEqual([]);
  });

  it("keeps a sign-out behind a registration still in flight", async () => {
    const t = setup({ status: "granted" });
    await Promise.all([t.controller.sync(), t.controller.release()]);
    expect(t.calls).toEqual(["register", "unregister", "native-unregister"]);
  });

  it("delivers the launching tap once", async () => {
    const t = setup({ status: "granted" });
    const first = response("1", { notificationId: "n1", url: "/support/2" });
    t.launchWith(first);
    const taps: PushTap[] = [];
    t.controller.onTap((tap) => taps.push(tap));
    t.tap(first);
    await new Promise((resolve) => setTimeout(resolve, 0));
    t.tap(response("2", {}));
    expect(taps).toEqual([
      { notificationId: "n1", url: "/support/2" },
      { notificationId: null, url: null },
    ]);
  });

  it("is inert on web", async () => {
    const controller = createPushController({
      key: "test",
      platform: "web",
      notifications: null,
      storage: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
      api: {
        registerDevicePushToken: async () => ({}),
        unregisterDevicePushToken: async () => ({}),
      },
    });
    expect(controller.supported).toBe(false);
    expect(await controller.enable()).toBe("unsupported");
    await controller.release();
  });
});
