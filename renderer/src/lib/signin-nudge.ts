export const NUDGE_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export interface NudgeInput {
  isSignedIn: boolean;
  isAuthLoading: boolean;
  localResultCount: number;
  dismissedAtMs: number | null;
  nowMs: number;
}

export function shouldShowSignInNudge(input: NudgeInput): boolean {
  const { isSignedIn, isAuthLoading, localResultCount, dismissedAtMs, nowMs } =
    input;
  if (isAuthLoading || isSignedIn || localResultCount < 1) return false;
  // A dismissal timestamp in the future (clock changed) is ignored.
  if (
    dismissedAtMs !== null &&
    dismissedAtMs <= nowMs &&
    nowMs - dismissedAtMs < NUDGE_SNOOZE_MS
  ) {
    return false;
  }
  return true;
}

export function parseDismissedAt(raw: string | null): number | null {
  if (raw === null || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}
