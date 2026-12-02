/** A bubble must be on screen this long before a keystroke can dismiss it. */
export const MIN_VISIBLE_MS = 300;

/** A message is the same message when its rule is, however its numbers differ. */
export function messageKey(message: { text: string; rule?: string }): string {
  return message.rule ?? message.text;
}

/** How long after a keystroke the player still counts as in the middle of a run. */
export const TYPING_GRACE_MS = 1500;

export function isTypingNow(lastKeyAtMs: number | null, nowMs: number): boolean {
  return lastKeyAtMs !== null && nowMs - lastKeyAtMs < TYPING_GRACE_MS;
}

export function isRepeat(lastText: string | null, text: string): boolean {
  return lastText === text;
}

/**
 * The keystroke that finishes a run lands just before the bubble it triggers,
 * so keys in the first moments must not dismiss it.
 */
export function shouldDismissOnKey(shownAtMs: number, nowMs: number): boolean {
  return nowMs - shownAtMs >= MIN_VISIBLE_MS;
}

/** True only the first time a key is claimed. */
export function claimOnce(seen: Set<string>, key: string): boolean {
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
}
