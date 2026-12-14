import { useEffect } from "react";
import { AppState } from "react-native";

import type { InstallReporter } from "./core";

/**
 * Reports on sign-in and each return to the foreground. Mount it once, above every screen.
 *
 * @param userId the signed-in user's id; `null` or `undefined` when signed out or not yet known.
 */
export function useAppInstallReport(reporter: InstallReporter, userId: string | null | undefined): void {
  useEffect(() => {
    if (!userId || !reporter.supported) return;
    // Offline must never block the app; the next foreground tries again.
    const run = () => void reporter.report(userId).catch(() => undefined);
    run();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    return () => subscription.remove();
  }, [reporter, userId]);
}
