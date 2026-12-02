export interface Point {
  x: number;
  y: number;
}

/** Position as a share of the free space (0 = left/top edge, 1 = right/bottom edge). */
export interface Fraction {
  fx: number;
  fy: number;
}

interface Viewport {
  w: number;
  h: number;
}

/** Bottom-right, a little in from the edges. */
export const DEFAULT_FRACTION: Fraction = { fx: 0.97, fy: 0.93 };

const clamp = (n: number, min: number, max: number) =>
  Math.min(Math.max(n, min), max);

export function clampPoint(p: Point, viewport: Viewport, size: number): Point {
  return {
    x: clamp(p.x, 0, Math.max(0, viewport.w - size)),
    y: clamp(p.y, 0, Math.max(0, viewport.h - size)),
  };
}

export function toFraction(p: Point, viewport: Viewport, size: number): Fraction {
  const freeW = Math.max(0, viewport.w - size);
  const freeH = Math.max(0, viewport.h - size);
  const c = clampPoint(p, viewport, size);
  return {
    fx: freeW > 0 ? c.x / freeW : 0,
    fy: freeH > 0 ? c.y / freeH : 0,
  };
}

export function fromFraction(f: Fraction, viewport: Viewport, size: number): Point {
  return clampPoint(
    {
      x: f.fx * Math.max(0, viewport.w - size),
      y: f.fy * Math.max(0, viewport.h - size),
    },
    viewport,
    size,
  );
}

export function isDrag(start: Point, now: Point, thresholdPx = 4): boolean {
  return Math.hypot(now.x - start.x, now.y - start.y) >= thresholdPx;
}

const inUnitRange = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;

export function parseStoredFraction(raw: string | null): Fraction {
  if (!raw) return DEFAULT_FRACTION;
  try {
    const value = JSON.parse(raw);
    if (value && inUnitRange(value.fx) && inUnitRange(value.fy)) {
      return { fx: value.fx, fy: value.fy };
    }
  } catch {
    // fall through to the default
  }
  return DEFAULT_FRACTION;
}
