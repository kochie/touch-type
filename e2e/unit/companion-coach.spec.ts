import { test, expect } from "@playwright/test";
import {
  coachMatch,
  coachRun,
  summariseRun,
} from "../../renderer/src/lib/companion/coach";
import type { RunSummary } from "../../renderer/src/lib/companion/types";

// A neutral run: 95% accurate, no personal best, nothing missed repeatedly.
const run = (over: Partial<RunSummary> = {}): RunSummary => ({
  correct: 95,
  incorrect: 5,
  netCpm: 300,
  missedKeys: {},
  personalBest: false,
  ...over,
});

test("a neutral run with no history says nothing", () => {
  expect(coachRun(run(), null)).toBeNull();
});

test("a personal best is praised even at 85% accuracy", () => {
  const msg = coachRun(run({ correct: 85, incorrect: 15, personalBest: true }), null);
  expect(msg?.tone).toBe("praise");
  expect(msg?.source).toBe("rules");
});

test("a 7-day streak is praised, an 8-day streak is not a milestone", () => {
  expect(coachRun(run({ streakDays: 7 }), null)?.tone).toBe("praise");
  expect(coachRun(run({ streakDays: 8 }), null)).toBeNull();
});

test("accuracy under 90% gets coaching that mentions accuracy", () => {
  const msg = coachRun(run({ correct: 89, incorrect: 11 }), null);
  expect(msg?.tone).toBe("coach");
  expect(msg?.text.toLowerCase()).toContain("accuracy");
});

test("exactly 90% accuracy is not low", () => {
  expect(coachRun(run({ correct: 90, incorrect: 10 }), null)).toBeNull();
});

test("a key missed three times is named, two times is not", () => {
  expect(coachRun(run({ missedKeys: { z: 3 } }), null)?.text).toContain("Z");
  expect(coachRun(run({ missedKeys: { z: 2 } }), null)).toBeNull();
});

test("a faster run with equal accuracy is praised; with no previous run it is not", () => {
  const prev = run({ netCpm: 280 });
  expect(coachRun(run({ netCpm: 300 }), prev)?.tone).toBe("praise");
  expect(coachRun(run({ netCpm: 300 }), null)).toBeNull();
});

test("faster but less accurate than the previous run is not praised", () => {
  const prev = run({ correct: 98, incorrect: 2, netCpm: 280 });
  expect(coachRun(run({ netCpm: 300 }), prev)).toBeNull();
});

test("priority: personal best, then streak, then low accuracy, then missed key, then improvement", () => {
  const lowAcc = { correct: 80, incorrect: 20, missedKeys: { z: 5 } };
  // personal best beats everything
  expect(coachRun(run({ ...lowAcc, personalBest: true, streakDays: 7 }), null)?.tone).toBe("praise");
  // streak beats low accuracy
  expect(coachRun(run({ ...lowAcc, streakDays: 7 }), null)?.tone).toBe("praise");
  // low accuracy beats a missed key
  const acc = coachRun(run(lowAcc), null);
  expect(acc?.text.toLowerCase()).toContain("accuracy");
  expect(acc?.text).not.toContain("Z");
  // a missed key beats improvement
  const key = coachRun(run({ netCpm: 320, missedKeys: { z: 3 } }), run({ netCpm: 280 }));
  expect(key?.tone).toBe("coach");
  expect(key?.text).toContain("Z");
});

test("winning a match celebrates with the victory animation and names the margin", () => {
  const msg = coachMatch({ won: true, myBestCpm: 412, opponentBestCpm: 400 });
  expect(msg.victory).toBe(true);
  expect(msg.tone).toBe("praise");
  expect(msg.text).toContain("12");
});

test("losing a match coaches without the victory animation and names the margin", () => {
  const msg = coachMatch({ won: false, myBestCpm: 388, opponentBestCpm: 402 });
  expect(msg.victory).toBeFalsy();
  expect(msg.tone).toBe("coach");
  expect(msg.text).toContain("14");
});

test("summariseRun counts misses per key and carries the flags through", () => {
  const summary = summariseRun(
    {
      correct: 120,
      incorrect: 3,
      time: "PT60S",
      keyPresses: [
        { key: "a", correct: true },
        { key: "z", correct: false },
        { key: "z", correct: false },
        { key: "p", correct: false },
      ],
    },
    true,
    14,
  );
  expect(summary).toEqual({
    correct: 120,
    incorrect: 3,
    netCpm: 120,
    missedKeys: { z: 2, p: 1 },
    personalBest: true,
    streakDays: 14,
  });
});
