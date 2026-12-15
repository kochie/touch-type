// BrowserWindow.loadURL() rejects with "ERR_<NAME> (<code>) loading '<url>'"
// whenever the navigation it started doesn't finish. Awaited inside the async
// app "ready" handler, that rejection has nowhere to go and Sentry records it
// as an unhandled promise rejection.

/** Returns the Chromium net error name from a loadURL rejection, or null. */
export function loadErrorCode(err: unknown): string | null {
  const message = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  return message.match(/^(ERR_[A-Z_]+) \(-?\d+\) loading /)?.[1] ?? null;
}

/**
 * ERR_ABORTED means another navigation replaced this one before it finished
 * (for example the renderer routing to /stats during startup). The window
 * still ends up on a page, so it isn't a failure.
 */
export function isSupersededNavigation(err: unknown): boolean {
  return loadErrorCode(err) === "ERR_ABORTED";
}
