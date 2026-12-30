export type Kind = 'nine' | 'near' | 'miss' | 'bad';

export interface Verdict {
  pts: number;
  streak: number;
  kind: Kind;
}

export interface RevealPlan {
  /** Seconds at which each dot lights up. */
  times: number[];
  /** Second at which the result is shown. */
  done: number;
}

const TARGET = 9;
export const MAX_STREAK = 5;
/** The freeze after dot 8, in seconds. */
export const HOLD = 0.7;

export function judge({ sum, bad }: { sum: number; bad?: boolean }, streak: number): Verdict {
  if (bad) return { pts: 0, streak: 0, kind: 'bad' };
  if (sum === TARGET) {
    const next = Math.min(streak + 1, MAX_STREAK);
    return { pts: 900 * next, streak: next, kind: 'nine' };
  }
  const near = Math.abs(sum - TARGET) === 1;
  return { pts: near ? 300 : 0, streak: 0, kind: near ? 'near' : 'miss' };
}

/** Dots light up faster and faster, then freeze after dot 8 whether the result is 8, 9 or more. */
export function revealPlan(n: number, bad?: boolean, hold = HOLD): RevealPlan {
  if (bad) return { times: [], done: 0.15 };
  const times: number[] = [];
  let t = 0;
  for (let i = 1; i <= n; i++) {
    t += i === 9 ? hold : i < 9 ? Math.max(0.05, 0.16 - 0.016 * i) : i === 10 ? 0.12 : 0.04;
    times.push(t);
  }
  return { times, done: n === 8 ? t + hold : n < 8 ? t + 0.25 : t };
}
