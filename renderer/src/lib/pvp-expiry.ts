const LIVE = new Set(["open", "in_progress"]);

/**
 * The server never flips a stale match to "expired"; it only refuses
 * submissions once expires_at has passed. Derive the status here so the UI
 * stops offering rounds the server will reject.
 */
export function effectiveStatus(status: string, expiresAt: string, nowMs: number): string {
  if (!LIVE.has(status)) return status;
  const expiry = Date.parse(expiresAt);
  return Number.isFinite(expiry) && expiry < nowMs ? "expired" : status;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface TimeLeft {
  label: string;
  /** Under 24 hours remain. */
  urgent: boolean;
}

/** Time remaining before a match expires, or null once it has (or if expires_at is unreadable). */
export function timeLeft(expiresAt: string, nowMs: number): TimeLeft | null {
  const expiry = Date.parse(expiresAt);
  if (!Number.isFinite(expiry)) return null;
  const ms = expiry - nowMs;
  if (ms < 0) return null;

  const urgent = ms < DAY;
  if (ms >= DAY) {
    return { label: `${Math.floor(ms / DAY)}d ${Math.floor((ms % DAY) / HOUR)}h left`, urgent };
  }
  if (ms >= HOUR) {
    return { label: `${Math.floor(ms / HOUR)}h ${Math.floor((ms % HOUR) / MINUTE)}m left`, urgent };
  }
  if (ms >= MINUTE) return { label: `${Math.floor(ms / MINUTE)}m left`, urgent };
  return { label: "<1m left", urgent };
}
