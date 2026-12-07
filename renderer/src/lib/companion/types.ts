export type CompanionTone = "coach" | "praise" | "unlock";

export interface CompanionMessage {
  text: string;
  tone: CompanionTone;
  source: "rules" | "ai";
  /** Stable id of the rule that produced this, so a changed number is still a repeat. */
  rule?: string;
  /** Play the avatar's one-shot victory animation as the bubble appears. */
  victory?: boolean;
  /** Play a short defeat animation after a lost match. */
  defeat?: boolean;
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
