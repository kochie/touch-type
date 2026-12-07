"use client";

import { useRef, useState, type ReactNode } from "react";
import { getArcadeMotion, type ArcadeActivity } from "./arcade-motion";
import { useHostHover, useOneShot, useSpriteFrame } from "./sprite-ticker";
import type { AvatarMotion } from "./AvatarComposite";

/** A baked eight-frame sheet; runtime shares the existing avatar clock. */
export function ArcadeAnimation({
  face,
  hat,
  size = 40,
  activity,
  motion = "idle",
  frame: pinned,
  onEnd,
  fallback,
}: {
  face: string;
  hat: string;
  size?: number;
  activity: ArcadeActivity;
  motion?: AvatarMotion;
  frame?: number;
  onEnd?: () => void;
  fallback: ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [failed, setFailed] = useState(false);
  const timing = getArcadeMotion(face, activity);
  const oneShot = activity === "victory" || activity === "defeat";
  const hovered = useHostHover(ref, motion === "hover");
  const shot = useOneShot(timing, oneShot && pinned === undefined, onEnd);
  const clock = useSpriteFrame(
    timing,
    !oneShot && pinned === undefined && (motion === "idle" || hovered),
    face,
  );
  const frame =
    motion === "off" && pinned === undefined
      ? 0
      : Math.max(
          0,
          Math.min(pinned ?? shot ?? clock, timing.frames.length - 1),
        );

  if (failed) return fallback;
  return (
    <span
      ref={ref}
      data-avatar-activity={activity}
      data-avatar-frame={frame}
      style={{
        display: "block",
        overflow: "hidden",
        width: size,
        height: size,
      }}
    >
      <img
        src={`/avatars/arcade-club/hats/${face}/${hat}-${activity}.png`}
        width={size * timing.frames.length}
        height={size}
        alt=""
        draggable={false}
        onError={() => setFailed(true)}
        style={{
          display: "block",
          width: size * timing.frames.length,
          height: size,
          maxWidth: "none",
          transform: `translateX(${-frame * size}px)`,
          imageRendering: "pixelated",
        }}
      />
    </span>
  );
}
