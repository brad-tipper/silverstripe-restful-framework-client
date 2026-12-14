// Tells the API which version this install runs: on sign-in, then whenever it changes or a day has passed.
import type { SessionStorage } from "../api/session";
import { unwrap } from "../api/errors";

type SdkResult = Promise<{ data?: unknown; error?: unknown; response?: Response }>;

export type AppInstallBody = {
  deviceId: string;
  platform: "ios" | "android";
  appVersion: string;
  buildNumber: string;
  osVersion?: string | null;
  updateId?: string | null;
  updatePublishedAt?: string | null;
};

/** The operation of the app's generated SDK that the reporter uses. */
export type InstallsApi = {
  recordAppInstall: (options: { body: AppInstallBody }) => SdkResult;
};

/** The parts of `react-native-device-info` the reporter uses; pass the module's default export. */
export type DeviceInfoModule = {
  getUniqueId: () => Promise<string>;
  getVersion: () => string;
  getBuildNumber: () => string;
  getSystemVersion: () => string;
};

/** The parts of `expo-updates` the reporter uses; pass the module. */
export type UpdatesModule = {
  updateId?: string | null;
  createdAt?: Date | null;
  isEmbeddedLaunch?: boolean;
};

export type InstallReporterOptions = {
  api: InstallsApi;
  /** `null` where there is nothing to report (web). */
  device: DeviceInfoModule | null;
  updates?: UpdatesModule | null;
  /** `Platform.OS`. */
  platform: string;
  storage: SessionStorage;
  now?: () => number;
};

export type InstallReporter = {
  readonly supported: boolean;
  /** Sends this install's version for the signed-in user, unless the same was sent in the last day. */
  report: (userId: string) => Promise<void>;
};

const STORAGE_KEY = "app-install-report";
const REPEAT_AFTER_MS = 24 * 60 * 60 * 1000;

export function createInstallReporter(options: InstallReporterOptions): InstallReporter {
  const { api, device, platform, storage, updates = null, now = Date.now } = options;
  const supported = device !== null && (platform === "ios" || platform === "android");
  let queue: Promise<void> = Promise.resolve();

  async function send(userId: string): Promise<void> {
    if (!supported) return;
    const overTheAir = updates && !updates.isEmbeddedLaunch ? updates : null;
    const body: AppInstallBody = {
      deviceId: await device!.getUniqueId(),
      platform: platform as "ios" | "android",
      appVersion: device!.getVersion(),
      buildNumber: device!.getBuildNumber(),
      osVersion: device!.getSystemVersion(),
      updateId: overTheAir?.updateId ?? null,
      updatePublishedAt: overTheAir?.createdAt?.toISOString() ?? null,
    };
    const signature = JSON.stringify([userId, body]);
    const last = parse(await storage.getItem(STORAGE_KEY));
    if (last?.signature === signature && now() - last.sentAt < REPEAT_AFTER_MS) return;
    await unwrap(api.recordAppInstall({ body }));
    await storage.setItem(STORAGE_KEY, JSON.stringify({ signature, sentAt: now() }));
  }

  return {
    supported,
    report(userId) {
      // One at a time, so two triggers cannot send the same report twice.
      const next = queue.then(() => send(userId));
      queue = next.catch(() => undefined);
      return next;
    },
  };
}

function parse(value: string | null): { signature: string; sentAt: number } | null {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
