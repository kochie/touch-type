import { test, expect } from "@playwright/test";
import {
  coachMatch,
  coachRun,
  streakAfterRun,
  summariseMatch,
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

test("every streak milestone the app's streak display celebrates is praised, and nothing else", () => {
  // Mirrors STREAK_MILESTONES in lib/streak_hook.tsx
  for (const days of [7, 14, 30, 50, 100, 150, 200, 365, 500, 1000]) {
    expect(coachRun(run({ streakDays: days }), null)?.tone).toBe("praise");
  }
  for (const days of [1, 6, 60, 99, 364]) {
    expect(coachRun(run({ streakDays: days }), null)).toBeNull();
  }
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

const matchRow = (over: Record<string, unknown> = {}) => ({
  creator_id: "me",
  joiner_id: "them",
  winner_id: "me",
  rounds: [
    { creator_cpm: 400, joiner_cpm: 380 },
    { creator_cpm: 412, joiner_cpm: 390 },
  ],
  ...over,
});

test("summariseMatch takes each side's best round from the creator's point of view", () => {
  expect(summariseMatch(matchRow(), "me")).toEqual({
    won: true,
    myBestCpm: 412,
    opponentBestCpm: 390,
  });
});

test("summariseMatch swaps sides when the player is the joiner", () => {
  expect(summariseMatch(matchRow(), "them")).toEqual({
    won: false,
    myBestCpm: 390,
    opponentBestCpm: 412,
  });
});

test("summariseMatch is null for a tie, where nobody won", () => {
  expect(summariseMatch(matchRow({ winner_id: null }), "me")).toBeNull();
});

test("summariseMatch is null when a side never posted a score, such as after a forfeit", () => {
  const forfeit = matchRow({
    rounds: [{ creator_cpm: 400, joiner_cpm: null }],
  });
  expect(summariseMatch(forfeit, "me")).toBeNull();
});

test("summariseMatch is null for someone who is not in the match", () => {
  expect(summariseMatch(matchRow(), "stranger")).toBeNull();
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

test("a missed space, enter or tab is named in words, not left blank", () => {
  expect(coachRun(run({ missedKeys: { " ": 3 } }), null)?.text).toContain("Space");
  expect(coachRun(run({ missedKeys: { "\n": 3 } }), null)?.text).toContain("Enter");
  expect(coachRun(run({ missedKeys: { "\t": 3 } }), null)?.text).toContain("Tab");
});

test("each rule has a stable id, so a changed percentage or count is still the same rule", () => {
  expect(coachRun(run({ correct: 87, incorrect: 13 }), null)?.rule).toBe("low-accuracy");
  expect(coachRun(run({ correct: 88, incorrect: 12 }), null)?.rule).toBe("low-accuracy");
  expect(coachRun(run({ missedKeys: { z: 3 } }), null)?.rule).toBe("missed-key");
  expect(coachRun(run({ missedKeys: { z: 5 } }), null)?.rule).toBe("missed-key");
  expect(coachRun(run({ personalBest: true }), null)?.rule).toBe("personal-best");
  expect(coachRun(run({ streakDays: 7 }), null)?.rule).toBe("streak");
  expect(coachRun(run({ netCpm: 300 }), run({ netCpm: 280 }))?.rule).toBe("faster");
});

test("a match won with a slower best round does not claim a CPM margin", () => {
  const msg = coachMatch({ won: true, myBestCpm: 400, opponentBestCpm: 450 });
  expect(msg.victory).toBe(true);
  expect(msg.text).not.toMatch(/by \d/);
});

test("a match lost with a faster best round does not claim a CPM margin", () => {
  const msg = coachMatch({ won: false, myBestCpm: 450, opponentBestCpm: 400 });
  expect(msg.tone).toBe("coach");
  expect(msg.defeat).toBe(true);
  expect(msg.text).not.toMatch(/by \d/);
});

test("a dead-level best round never reads as a margin of zero", () => {
  expect(coachMatch({ won: true, myBestCpm: 400, opponentBestCpm: 400 }).text).not.toMatch(/by \d/);
});

test("summariseMatch is null when the match ended by forfeit, even if scores exist", () => {
  expect(summariseMatch(matchRow({ forfeited_by: "them" }), "me")).toBeNull();
});

test("streakAfterRun leaves the streak alone when the player already practised today", () => {
  expect(streakAfterRun("2026-12-02", "2026-12-02", "2026-12-01", 5)).toBeUndefined();
});

test("streakAfterRun extends the streak when the last activity was yesterday", () => {
  expect(streakAfterRun("2026-12-01", "2026-12-02", "2026-12-01", 6)).toBe(7);
});

test("streakAfterRun restarts at 1 after a gap, even if the stored streak is stale", () => {
  expect(streakAfterRun("2026-11-28", "2026-12-02", "2026-12-01", 6)).toBe(1);
  expect(streakAfterRun(null, "2026-12-02", "2026-12-01", 0)).toBe(1);
});
