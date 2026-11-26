import { trackEvent } from "fathom-client";

export type FunnelEvent =
  | "first_test_completed"
  | "signin_nudge_shown"
  | "signin_nudge_accepted"
  | "signin_nudge_dismissed";

/**
 * Record a funnel event in Fathom. Never throws: analytics must not break the app.
 * `tracker` is injectable for tests. Keep this module free of `@/` imports so
 * Playwright unit specs can import it by relative path.
 */
export function trackFunnelEvent(
  name: FunnelEvent,
  tracker: (name: string) => void = (n) => trackEvent(n),
): void {
  try {
    tracker(name);
  } catch {
    // swallow
  }
}
