import durations from "./arcade-timings.json";
import authoredIdles from "./arcade-authored-idles.json";

export type ArcadeActivity = keyof typeof durations;
export const ARCADE_ACTIVITIES = Object.keys(durations) as ArcadeActivity[];

const labels: Record<ArcadeActivity, string[]> = {
  idle: [
    "rest",
    "inhale",
    "breathe",
    "blink",
    "blink hold",
    "exhale",
    "settle",
    "rest",
  ],
  typing: [
    "left tap",
    "right tap",
    "left tap",
    "right tap",
    "left tap",
    "right tap",
    "left tap",
    "right tap",
  ],
  victory: [
    "ready",
    "anticipate",
    "lift",
    "celebrate",
    "celebrate hold",
    "lower",
    "land",
    "settle",
  ],
  defeat: ["rest", "sink", "droop", "sigh", "hold", "recover", "lift", "rest"],
};

export const ARCADE_MOTIONS = Object.fromEntries(
  ARCADE_ACTIVITIES.map((activity) => [
    activity,
    {
      frames: durations[activity].map(() => null),
      labels: labels[activity],
      offsets: durations[activity].map(() => [0, 0] as [number, number]),
      timeline: durations[activity].map(
        (ms, frame) => [frame, ms] as [number, number],
      ),
      total: durations[activity].reduce((sum, ms) => sum + ms, 0),
    },
  ]),
) as Record<
  ArcadeActivity,
  {
    frames: null[];
    labels: string[];
    offsets: [number, number][];
    timeline: [number, number][];
    total: number;
  }
>;

/** Authored idles have their own pacing. Other states retain the shared clock. */
export function getArcadeMotion(face: string, activity: ArcadeActivity) {
  const standard = ARCADE_MOTIONS[activity];
  if (activity !== "idle" || !(face in authoredIdles)) return standard;
  const authored = authoredIdles[face as keyof typeof authoredIdles];
  return {
    ...standard,
    labels: authored.labels,
    timeline: authored.durations.map((ms, frame): [number, number] => [frame, ms]),
    total: authored.durations.reduce((sum, ms) => sum + ms, 0),
  };
}
