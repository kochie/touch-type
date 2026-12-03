// The ghost stores only offsets into the shared passage and elapsed time.
// It never consumes a player's typed keys or feeds back into scoring.
export type GhostPoint = [elapsedMs: number, position: number];

export const MAX_GHOST_POINTS = 4096;
export const MAX_GHOST_MS = 60 * 60 * 1000;

export function parseGhost(value: unknown, passageLength: number): GhostPoint[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_GHOST_POINTS) return null;

  let lastTime = 0;
  let lastPosition = 0;
  const points: GhostPoint[] = [];
  for (const point of value) {
    if (!Array.isArray(point) || point.length !== 2) return null;
    const [ms, position] = point;
    if (!Number.isInteger(ms) || ms < lastTime || ms > MAX_GHOST_MS ||
        !Number.isInteger(position) || position < 0 || position > passageLength ||
        Math.abs(position - lastPosition) !== 1) return null;
    points.push([ms, position]);
    lastTime = ms;
    lastPosition = position;
  }
  return points[0][0] === 0 && lastPosition === passageLength ? points : null;
}

export function makeGhostRecorder() {
  const points: GhostPoint[] = [];
  let start: number | undefined;
  let overflow = false;
  return {
    record(now: number, position: number) {
      start ??= now;
      const time = Math.floor(now - start);
      if (time > MAX_GHOST_MS || points.length >= MAX_GHOST_POINTS) overflow = true;
      if (!overflow) points.push([time, position]);
    },
    finish(passageLength: number) {
      return overflow ? null : parseGhost(points, passageLength);
    },
  };
}

export function ghostFrame(points: readonly GhostPoint[], elapsedMs: number) {
  // Use the last point at/before the clock, including same-ms keypresses.
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[mid][0] <= elapsedMs) lo = mid + 1;
    else hi = mid;
  }
  return {
    position: lo === 0 ? 0 : points[lo - 1][1],
    nextAt: points[lo]?.[0],
  };
}
