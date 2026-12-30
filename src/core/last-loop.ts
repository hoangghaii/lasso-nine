/** The Last Loop: one more loop on a fresh, still board after the 60 s. */
import { judge, type Verdict } from './scoring';

/** Only the comparison with the prototype, which has no Last Loop, turns this off. */
export const LAST_LOOP = true;
/** Boards to choose from. */
export const LAST_CANDIDATES = 10;
/** Seconds to look and start a loop. They stop while a line is drawn. */
export const LAST_T = 9;
/** The freeze after dot 8, and how long the result stays, in seconds. */
export const LAST_HOLD = 1.4;
export const LAST_RESULT_T = 1.8;
export const LAST_POINTS = 3000;

/** Exactly 9 is worth the same with or without a streak; everything else scores 0. */
export function judgeLast(caught: { sum: number; bad?: boolean }, streak: number): Verdict {
  const verdict = judge(caught, streak);
  return { ...verdict, pts: verdict.kind === 'nine' ? LAST_POINTS : 0 };
}
