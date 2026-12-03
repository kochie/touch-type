"use client";

import { useState, type ReactNode } from "react";
import { useSettings } from "@/lib/settings_hook";

const portraits = new Set(["ghost", "nerd", "goldbot"]);

export function hasArcadePortrait(face: string) {
  return portraits.has(face);
}

export function ArcadePortrait({
  face,
  name,
  size = 40,
  animate,
  fallback,
}: {
  face: string;
  name: string;
  size?: number;
  animate: boolean;
  fallback: ReactNode;
}) {
  const { reduceMotion } = useSettings();
  const [failedIdle, setFailedIdle] = useState(false);
  const [failedStill, setFailedStill] = useState(false);
  const asset = `/avatars/arcade-club/${face}`;
  if (failedStill) return fallback;

  return (
    <picture>
      {animate && !reduceMotion && !failedIdle && (
        <source
          media="(prefers-reduced-motion: no-preference)"
          type="image/webp"
          srcSet={`${asset}.webp`}
        />
      )}
      <img
        src={`${asset}.png`}
        width={size}
        height={size}
        alt={name}
        draggable={false}
        style={{ display: "block", imageRendering: "auto" }}
        onError={(event) => {
          if (event.currentTarget.currentSrc.endsWith(".webp")) {
            setFailedIdle(true);
          } else {
            setFailedStill(true);
          }
        }}
      />
    </picture>
  );
}
