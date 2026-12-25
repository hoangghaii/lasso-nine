export interface Ranked {
  score: number;
  /** When the round ended, in milliseconds. Very old rounds have none. */
  at?: number;
  /** Taken off the leaderboard by staff. The round itself stays stored. */
  hidden?: boolean;
}

export const dayOf = (time: number): string => new Date(time).toDateString();

/** Today's rounds, highest score first; on a tie the earlier one wins. Scores of 0 and hidden rounds are left out. */
export function ranking<T extends Ranked>(log: readonly T[], now: number): (T & { at: number })[] {
  return log
    .filter((r): r is T & { at: number } => !!r.at && r.score > 0 && !r.hidden && dayOf(r.at) === dayOf(now))
    .sort((a, b) => b.score - a.score || a.at - b.at);
}

/** Hide the one round that ended at `at`, whoever else has the same name. */
export const hideRound = <T extends Ranked>(log: readonly T[], at: number): T[] =>
  log.map((r) => (r.at === at ? { ...r, hidden: true } : r));

/** Hide every round of the day. */
export const hideDay = <T extends Ranked>(log: readonly T[], now: number): T[] =>
  log.map((r) => (r.at && dayOf(r.at) === dayOf(now) ? { ...r, hidden: true } : r));
