import type { HatDef } from "@/lib/avatars";
import { HAT_SPRITES } from "./sprite-data";

// Crop the empty space reserved for faces in the original hat-layer canvas.
const viewBoxes = Object.fromEntries(
  Object.entries(HAT_SPRITES).map(([slug, grid]) => {
    let left = 32,
      top = 32,
      right = 0,
      bottom = 0;
    grid.forEach((row, y) =>
      row.forEach((color, x) => {
        if (!color) return;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }),
    );
    return [
      slug,
      `${left * 2 - 2} ${top * 2 - 2} ${(right - left + 1) * 2 + 4} ${(bottom - top + 1) * 2 + 4}`,
    ];
  }),
);

export function HatIcon({ hat, size = 36 }: { hat: HatDef; size?: number }) {
  const Hat = hat.Component;
  if (!Hat) {
    return (
      <span
        aria-hidden="true"
        className="text-[10px] font-semibold text-slate-400"
      >
        None
      </span>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBoxes[hat.slug] ?? "0 0 64 64"}
      aria-hidden="true"
      focusable="false"
    >
      <Hat />
    </svg>
  );
}
