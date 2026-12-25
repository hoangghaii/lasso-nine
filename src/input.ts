import { selfLoop, type Point } from './core/geometry';
import { viewOf } from './core/view';
import { DRAW_T, INK } from './core/world';
import type { Game } from './game';

/** The line being drawn. */
export interface Line {
  p: Point[];
  /** Length in units and age in seconds. */
  len: number;
  t: number;
  /** When the button went down (ms). */
  down: number;
  /** Click mode: started by a quick click, closed by the next one. */
  tap: boolean;
  /** Most clouds inside so far, for the entering sound. */
  clouds: number;
}

export const newLine = (at: Point): Line => ({ p: [at], len: 0, t: 0, down: performance.now(), tap: false, clouds: 0 });

/** Share of ink and time left, 1 to 0. */
export const inkLeft = (line: Line): number => Math.max(0, 1 - Math.max(line.len / INK, line.t / DRAW_T));

/** Add a point. Returns the finished loop when this point closes it. */
export function extend(line: Line, q: Point): Point[] | null {
  const last = line.p.at(-1)!;
  const start = line.p[0]!;
  const d = Math.hypot(q.x - last.x, q.y - last.y);
  if (d < 6) return null;
  line.p.push(q);
  line.len += d;
  const crossed = selfLoop(line.p);
  if (crossed) return crossed;
  const home = line.len > 350 && Math.hypot(q.x - start.x, q.y - start.y) < 45;
  return home || line.len > INK ? line.p : null;
}

export function bindPointer(canvas: HTMLCanvasElement, game: Game): void {
  const at = (e: PointerEvent): Point => {
    const b = canvas.getBoundingClientRect();
    const { scale, side, above } = viewOf(b.width, b.height);
    return { x: (e.clientX - b.left) / scale - side, y: (e.clientY - b.top) / scale - above };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (game.press(at(e))) canvas.setPointerCapture(e.pointerId);
  });
  // On the whole window: in click mode the pointer may pass over a button without breaking the line.
  addEventListener('pointermove', (e) => {
    if (!game.line) return;
    // Fast hands produce several positions per frame; use them all.
    const all = e.getCoalescedEvents?.() ?? [];
    for (const step of all.length ? all : [e]) {
      if (!game.line) return;
      const loop = extend(game.line, at(step));
      if (loop) return game.close(loop);
    }
  });
  canvas.addEventListener('pointerup', () => {
    const { line } = game;
    if (!line || line.tap) return;
    if (performance.now() - line.down < 250 && line.len < 15) line.tap = true;
    else game.close(line.p);
  });
  canvas.addEventListener('pointercancel', () => {
    game.line = null;
  });
}

export function bindKeys(game: Game): void {
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.target instanceof HTMLInputElement) return;
    const key = e.key.toLowerCase();
    if (key === 'm') game.setMuted(!game.sound.muted);
    else if (key === 'l') game.toggle('log');
    else if (key === 'b') game.toggle('board');
    else if (key === 'escape') game.escape();
  });
}
