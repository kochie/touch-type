import { durationToMinutes } from "../duration";
import type { CompanionMessage, MatchSummary, RunSummary } from "./types";

// Mirrors STREAK_MILESTONES in lib/streak_hook.tsx, which can't be imported
// here without pulling React into this pure module.
const STREAK_MILESTONES = new Set([7, 14, 30, 50, 100, 150, 200, 365, 500, 1000]);
const LOW_ACCURACY = 0.9;
const REPEATED_MISS = 3;

const accuracyOf = (r: RunSummary): number => {
  const total = r.correct + r.incorrect;
  return total > 0 ? r.correct / total : 1;
};

const rules = (
  text: string,
  tone: CompanionMessage["tone"],
): CompanionMessage => ({ text, tone, source: "rules" });

export function coachRun(
  run: RunSummary,
  previous: RunSummary | null,
): CompanionMessage | null {
  if (run.personalBest) {
    return rules("A new personal best. That one was clean.", "praise");
  }

  if (run.streakDays !== undefined && STREAK_MILESTONES.has(run.streakDays)) {
    return rules(`${run.streakDays} days in a row. Keep it going.`, "praise");
  }

  const accuracy = accuracyOf(run);
  if (accuracy < LOW_ACCURACY) {
    return rules(
      `Accuracy was ${Math.round(accuracy * 100)}%. Slow down a touch; accuracy first, speed follows.`,
      "coach",
    );
  }

  const worst = Object.entries(run.missedKeys)
    .filter(([, n]) => n >= REPEATED_MISS)
    .sort((a, b) => b[1] - a[1])[0];
  if (worst) {
    return rules(
      `You missed ${worst[0].toUpperCase()} ${worst[1]} times. Check the Key Map and give it some practice.`,
      "coach",
    );
  }

  if (previous && run.netCpm > previous.netCpm && accuracy >= accuracyOf(previous)) {
    return rules("Faster than last run, and just as accurate. Nice.", "praise");
  }

  return null;
}

export function coachMatch(match: MatchSummary): CompanionMessage {
  const margin = Math.abs(Math.round(match.myBestCpm - match.opponentBestCpm));
  if (match.won) {
    return {
      ...rules(`You won by ${margin} CPM. Well typed.`, "praise"),
      victory: true,
    };
  }
  return rules(
    `Lost by ${margin} CPM. Stay patient, accuracy wins close ones.`,
    "coach",
  );
}

interface MatchInput {
  creator_id: string;
  joiner_id: string | null;
  winner_id: string | null;
  rounds: { creator_cpm: number | null; joiner_cpm: number | null }[];
}

/**
 * The match from one player's point of view, or null when there is nothing
 * fair to say: they are not in it, nobody won, or a side never posted a score
 * (a forfeit would otherwise read as "you won by 412 CPM").
 */
export function summariseMatch(
  match: MatchInput,
  userId: string,
): MatchSummary | null {
  const isCreator = match.creator_id === userId;
  if (!isCreator && match.joiner_id !== userId) return null;
  if (!match.winner_id) return null;

  const best = (side: "creator_cpm" | "joiner_cpm") =>
    match.rounds.reduce((top, r) => Math.max(top, r[side] ?? 0), 0);
  const myBestCpm = best(isCreator ? "creator_cpm" : "joiner_cpm");
  const opponentBestCpm = best(isCreator ? "joiner_cpm" : "creator_cpm");
  if (myBestCpm <= 0 || opponentBestCpm <= 0) return null;

  return { won: match.winner_id === userId, myBestCpm, opponentBestCpm };
}

interface RunInput {
  correct: number;
  incorrect: number;
  time: unknown;
  keyPresses: { key: string; correct: boolean }[];
}

export function summariseRun(
  result: RunInput,
  personalBest: boolean,
  streakDays?: number,
): RunSummary {
  const minutes = durationToMinutes(result.time);
  const missedKeys: Record<string, number> = {};
  for (const press of result.keyPresses) {
    if (!press.correct) missedKeys[press.key] = (missedKeys[press.key] ?? 0) + 1;
  }
  return {
    correct: result.correct,
    incorrect: result.incorrect,
    netCpm: minutes > 0 ? result.correct / minutes : 0,
    missedKeys,
    personalBest,
    streakDays,
  };
}
