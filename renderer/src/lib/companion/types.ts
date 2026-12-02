export type CompanionTone = "coach" | "praise" | "unlock";

export interface CompanionMessage {
  text: string;
  tone: CompanionTone;
  source: "rules" | "ai";
  /** Play the avatar's one-shot victory animation as the bubble appears. */
  victory?: boolean;
}

export interface RunSummary {
  correct: number;
  incorrect: number;
  netCpm: number;
  /** Misses per pressed-for key, e.g. { z: 3 }. */
  missedKeys: Record<string, number>;
  personalBest: boolean;
  streakDays?: number;
}

export interface MatchSummary {
  won: boolean;
  myBestCpm: number;
  opponentBestCpm: number;
}
