export interface Point {
  x: number;
  y: number;
}

/** Loops smaller than this (square units) are ignored. */
export const MIN_AREA = 4000;

export function inPoly(p: readonly Point[], x: number, y: number): boolean {
  let inside = false;
  let b = p.at(-1);
  if (!b) return false;
  for (const a of p) {
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    b = a;
  }
  return inside;
}

export function area(p: readonly Point[]): number {
  let sum = 0;
  let b = p.at(-1);
  if (!b) return 0;
  for (const a of p) {
    sum += b.x * a.y - a.x * b.y;
    b = a;
  }
  return Math.abs(sum / 2);
}

/** Where segment a-b meets segment c-d, or null. */
export function cross(a: Point, b: Point, c: Point, d: Point): Point | null {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const k = r.x * s.y - r.y * s.x;
  if (!k) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / k;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / k;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + t * r.x, y: a.y + t * r.y } : null;
}

/** The loop closed by the newest segment crossing an older one. Tiny loops from a shaky hand are skipped. */
export function selfLoop(p: readonly Point[]): Point[] | null {
  const from = p.at(-2);
  const to = p.at(-1);
  if (!from || !to) return null;
  for (let i = 0; i < p.length - 3; i++) {
    const hit = cross(p[i]!, p[i + 1]!, from, to);
    if (hit) {
      const loop = [hit, ...p.slice(i + 1, p.length - 1)];
      if (area(loop) >= MIN_AREA) return loop;
    }
  }
  return null;
}
