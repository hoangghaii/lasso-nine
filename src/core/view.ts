import { H, W } from './world';

/** Where the 1600 x 900 playfield sits in a window: centred, as large as fits. */
export interface View {
  /** Window pixels per unit. */
  scale: number;
  /** Sky beside the playfield on each side, and above and below it, in units. */
  side: number;
  above: number;
}

export function viewOf(width: number, height: number): View {
  const scale = Math.min(width / W, height / H);
  return { scale, side: (width / scale - W) / 2, above: (height / scale - H) / 2 };
}
