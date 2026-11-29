import { useEffect, useRef, useState } from "react";
import { AppState, Linking } from "react-native";

import type { PushController, PushStatus, PushTap } from "./controller";

export type UsePushOptions = {
  /** The signed-in user's id, `null` when signed out, `undefined` while that is not yet known. */
  userId: string | null | undefined;
  /** Open what a tapped push points at. */
  onTap: (tap: PushTap) => void;
  /** A push arrived while the app was open. */
  onReceived: () => void;
};

/**
 * Keeps this device's registration in step with the session. Mount it once, above every screen,
 * where it stays mounted after sign-out so it can release the device.
 */
export function usePushLifecycle(controller: PushController, options: UsePushOptions): void {
  const { userId } = options;
  const handlers = useRef(options);
  useEffect(() => {
    handlers.current = options;
  });

  useEffect(() => {
    if (userId === undefined) return;
    // Offline or a missing push credential must never block the app.
    const run = () => void (userId ? controller.sync() : controller.release()).catch(() => undefined);
    run();
    if (!userId) return;
    // The permission may have changed in system settings while the app was in the background.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      run();
      handlers.current.onReceived();
    });
    return () => subscription.remove();
  }, [controller, userId]);

  useEffect(() => controller.onReceived(() => handlers.current.onReceived()), [controller]);

  const signedIn = Boolean(userId);
  useEffect(() => {
    // A tap that started the app waits here until the session is restored.
    if (!signedIn) return;
    return controller.onTap((tap) => handlers.current.onTap(tap));
  }, [controller, signedIn]);
}

/** The push switch shown in the panel. */
export function usePushSetting(controller: PushController) {
  const [status, setStatus] = useState<PushStatus>(controller.supported ? "off" : "unsupported");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const unsubscribe = controller.subscribe(setStatus);
    void controller.sync().catch(() => undefined);
    return unsubscribe;
  }, [controller]);

  async function change(action: () => Promise<PushStatus>) {
    setBusy(true);
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return {
    status,
    busy,
    /** The last attempt did not work (offline, or push is not set up for this build). */
    failed,
    enable: () => change(() => controller.enable()),
    disable: () => change(() => controller.disable()),
    /** For `blocked`. Coming back to the app picks up the new permission. */
    openSettings: () => Linking.openSettings(),
  };
}
