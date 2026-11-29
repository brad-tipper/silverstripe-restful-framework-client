// Turns push on and off for this device. Push is on exactly when the API holds this device's token.

import { unwrap } from "../api/errors";
import type { SessionStorage } from "../api/session";

type SdkResult = Promise<{ data?: unknown; error?: unknown; response?: Response }>;

/** The operations of the app's generated SDK that push registration uses. */
export type PushApi = {
  registerDevicePushToken: (options: {
    body: { token: string; platform: "ios" | "android"; timezone?: string | null };
  }) => SdkResult;
  unregisterDevicePushToken: (options: { body: { token: string } }) => SdkResult;
};

type Permission = { status: string; granted?: boolean; canAskAgain?: boolean };

export type PushTap = { notificationId: string | null; url: string | null };

type TapResponse = {
  notification: { request: { identifier: string; content: { data?: unknown } } };
};

/** The part of `expo-notifications` used here. Pass the module itself; it is not a dependency of this package. */
export type ExpoNotificationsModule = {
  getPermissionsAsync(): Promise<Permission>;
  requestPermissionsAsync(): Promise<Permission>;
  getExpoPushTokenAsync(options?: { projectId?: string }): Promise<{ data: string }>;
  unregisterForNotificationsAsync(): Promise<void>;
  setNotificationChannelAsync(id: string, channel: { name: string; importance: number }): Promise<unknown>;
  setNotificationHandler(handler: {
    handleNotification: () => Promise<{
      shouldShowBanner: boolean;
      shouldShowList: boolean;
      shouldPlaySound: boolean;
      shouldSetBadge: boolean;
    }>;
  }): void;
  setBadgeCountAsync(count: number): Promise<boolean>;
  addNotificationReceivedListener(listener: () => void): { remove(): void };
  addNotificationResponseReceivedListener(listener: (response: any) => void): { remove(): void };
  getLastNotificationResponseAsync(): Promise<any>;
  clearLastNotificationResponseAsync(): Promise<void>;
  AndroidImportance: { DEFAULT: number };
};

/**
 * - `unsupported`: web, or a build without push.
 * - `on`: this device is registered.
 * - `off`: not registered; `enable()` can turn it on.
 * - `blocked`: the person refused, and only the system settings can change it.
 */
export type PushStatus = "unsupported" | "on" | "off" | "blocked";

export type PushControllerOptions = {
  api: PushApi;
  /** `null` where push does not exist (web). */
  notifications: ExpoNotificationsModule | null;
  platform: string;
  /** The EAS project id (`Constants.expoConfig.extra.eas.projectId`). */
  projectId?: string;
  storage: SessionStorage;
  timezone?: () => string | undefined;
  /** Prefix for the two storage keys. */
  key: string;
};

export type PushController = ReturnType<typeof createPushController>;

export function parseTap(response: TapResponse): PushTap {
  const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
  return { notificationId: text(data.notificationId), url: text(data.url) };
}

export function createPushController(options: PushControllerOptions) {
  const { api, notifications, platform, storage } = options;
  const tokenKey = `${options.key}.push-token`;
  const optOutKey = `${options.key}.push-opt-out`;
  const supported = notifications !== null && (platform === "ios" || platform === "android");

  // One operation at a time, so a sign-out cannot be overtaken by a registration still in flight.
  let queue: Promise<unknown> = Promise.resolve();
  function serial<T>(task: () => Promise<T>): Promise<T> {
    const next = queue.then(task, task);
    queue = next.catch(() => undefined);
    return next;
  }

  const listeners = new Set<(status: PushStatus) => void>();
  function publish(status: PushStatus): PushStatus {
    for (const listener of listeners) listener(status);
    return status;
  }

  const granted = (permission: Permission) => permission.granted ?? permission.status === "granted";
  const denied = (permission: Permission) =>
    permission.status === "denied" && permission.canAskAgain === false;

  async function register(module: ExpoNotificationsModule): Promise<PushStatus> {
    if (platform === "android") {
      // Android 13 will not show the permission prompt until a channel exists.
      await module.setNotificationChannelAsync("default", {
        name: "Notifications",
        importance: module.AndroidImportance.DEFAULT,
      });
    }
    const { data } = await module.getExpoPushTokenAsync(
      options.projectId ? { projectId: options.projectId } : undefined,
    );
    await unwrap(
      api.registerDevicePushToken({
        body: {
          token: data,
          platform: platform as "ios" | "android",
          timezone: options.timezone?.() ?? null,
        },
      }),
    );
    await storage.setItem(tokenKey, data);
    return "on";
  }

  async function forgetToken(): Promise<void> {
    const token = await storage.getItem(tokenKey);
    if (!token) return;
    try {
      await unwrap(api.unregisterDevicePushToken({ body: { token } }));
    } catch {
      // Signed out or offline. unregisterForNotificationsAsync below still stops delivery, and
      // the server drops the token when Expo reports it dead.
    }
    await storage.removeItem(tokenKey);
  }

  return {
    supported,

    subscribe(listener: (status: PushStatus) => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Re-registers when already allowed. Never shows a permission prompt. */
    sync(): Promise<PushStatus> {
      return serial(async () => {
        if (!supported) return publish("unsupported");
        const permission = await notifications.getPermissionsAsync();
        if (denied(permission)) {
          await forgetToken();
          return publish("blocked");
        }
        if (!granted(permission) || (await storage.getItem(optOutKey))) {
          await forgetToken();
          return publish("off");
        }
        return publish(await register(notifications));
      });
    },

    /** Call from a button press: asks for permission if needed. */
    enable(): Promise<PushStatus> {
      return serial(async () => {
        if (!supported) return publish("unsupported");
        await storage.removeItem(optOutKey);
        if (platform === "android") {
          await notifications.setNotificationChannelAsync("default", {
            name: "Notifications",
            importance: notifications.AndroidImportance.DEFAULT,
          });
        }
        let permission = await notifications.getPermissionsAsync();
        if (!granted(permission) && !denied(permission)) {
          permission = await notifications.requestPermissionsAsync();
        }
        if (!granted(permission)) return publish(denied(permission) ? "blocked" : "off");
        return publish(await register(notifications));
      });
    },

    /** The person turned push off on this device. */
    disable(): Promise<PushStatus> {
      return serial(async () => {
        if (!supported) return publish("unsupported");
        await storage.setItem(optOutKey, "1");
        await forgetToken();
        return publish("off");
      });
    },

    /** Signed out: this device must not receive that account's notifications. */
    release(): Promise<PushStatus> {
      return serial(async () => {
        if (!supported) return publish("unsupported");
        if (await storage.getItem(tokenKey)) {
          await forgetToken();
          await notifications.unregisterForNotificationsAsync().catch(() => undefined);
          await notifications.setBadgeCountAsync(0).catch(() => false);
        }
        return publish("off");
      });
    },

    /** Shows pushes that arrive while the app is open, and reports them. */
    onReceived(listener: () => void): () => void {
      if (!supported) return () => undefined;
      notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: false,
          shouldSetBadge: true,
        }),
      });
      const subscription = notifications.addNotificationReceivedListener(listener);
      return () => subscription.remove();
    },

    /** Reports each tapped push once, including the one that started the app. */
    onTap(listener: (tap: PushTap) => void): () => void {
      if (!supported) return () => undefined;
      let active = true;
      let handled: string | null = null;
      const deliver = (response: TapResponse) => {
        const id = response.notification.request.identifier;
        if (!active || id === handled) return;
        handled = id;
        void notifications.clearLastNotificationResponseAsync().catch(() => undefined);
        listener(parseTap(response));
      };
      const subscription = notifications.addNotificationResponseReceivedListener(deliver);
      void notifications
        .getLastNotificationResponseAsync()
        .then((response) => {
          if (response) deliver(response);
        })
        .catch(() => undefined);
      return () => {
        active = false;
        subscription.remove();
      };
    },

    setBadge(count: number): void {
      if (supported) void notifications.setBadgeCountAsync(count).catch(() => false);
    },
  };
}
