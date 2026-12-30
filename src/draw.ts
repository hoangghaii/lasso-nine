/** Draws the whole playfield. Everything is vector shapes, so it stays sharp at any size. */
import { TITLE } from './config';
import { body, core, DOT_RADIUS, LOOKS, spots, type Body } from './core/clouds';
import type { Point } from './core/geometry';
import { LAST_POINTS } from './core/last-loop';
import { ENTER_T } from './core/opening';
import { ranking } from './core/ranking';
import { viewOf } from './core/view';
import { GUIDE, H, ROUND, W, type Cloud, type World } from './core/world';
import type { Game, Reveal } from './game';
import { inkLeft } from './input';
import { drawPayoff, nineSize, wordSize } from './payoff';

const WHITE = '#fff';
const YELLOW = '#ffd34d';
const CREAM = '#ffe9a8';
const GREEN = '#7dffb0';
const CORAL = '#ff8c8c';
const NAVY = '#0b2a5c';
const STORM = '#2a3350';
const BOLT = '#ffdf3d';

/** A storm: a small cloud of the same family, with a lightning bolt through its danger point. */
const STORM_BODY: Body = { puffs: [[-42, -8, 22], [-15, -23, 31], [19, -16, 26], [44, -5, 19]], base: 14 };
const BOLT_SHAPE = [[4, -20], [-17, 14], [-3, 14], [-11, 48], [19, 5], [4, 5], [16, -20]] as const;
/** The "Click to play" cloud: wide, warm white and without dots, so it does not look playable. */
const SIGN_BODY: Body = {
  puffs: [[-150, -30, 30], [-104, -48, 38], [-42, -56, 44], [28, -52, 40], [92, -46, 40], [146, -28, 28]],
  base: 0,
};
export const SIGN = '#fffbea';
/** The rope around the name. */
export const ROPE = { edge: 15, width: 9 };
/** Seconds a storm takes to puff up, and to be announced. */
const STORM_IN = 0.3;
const STORM_HINT = 4;
const BONUS = `+${LAST_POINTS.toLocaleString('en-US')}`;

export interface Painter {
  draw(game: Game): void;
}

/**
 * Makes the canvas fill the window and returns a function that paints the sky over all of it.
 * The playfield keeps its shape in the middle; its units are the canvas units.
 * `evening` is how far the evening sky has come in, 0 to 1.
 */
function createSky(canvas: HTMLCanvasElement, g: Ctx, fitted?: () => void): (evening?: number) => void {
  let sky: CanvasGradient;
  let dusk: CanvasGradient;
  let horizon: Path2D;
  let area: [x: number, y: number, width: number, height: number];
  function fit(): void {
    const { scale, side, above } = viewOf(innerWidth, innerHeight);
    const [width, height] = [W + 2 * side, H + 2 * above];
    canvas.style.width = `${width * scale}px`;
    canvas.style.height = `${height * scale}px`;
    const k = Math.max(1, Math.min(2, scale * devicePixelRatio));
    canvas.width = Math.round(width * k);
    canvas.height = Math.round(height * k);
    const [kx, ky] = [canvas.width / width, canvas.height / height];
    g.setTransform(kx, 0, 0, ky, side * kx, above * ky);
    sky = g.createLinearGradient(0, -above, 0, H + above);
    sky.addColorStop(0, '#1273d4');
    sky.addColorStop(0.55, '#3fa6ee');
    sky.addColorStop(1, '#a5dbf8');
    dusk = g.createLinearGradient(0, -above, 0, H + above);
    dusk.addColorStop(0, '#1c2163');
    dusk.addColorStop(0.5, '#6b4ba0');
    dusk.addColorStop(0.8, '#d9708f');
    dusk.addColorStop(1, '#ffb380');
    horizon = horizonClouds(side, H + above);
    area = [-side, -above, width, height];
    fitted?.();
  }
  addEventListener('resize', fit);
  fit();
  return (evening = 0) => {
    g.fillStyle = sky;
    g.fillRect(...area);
    if (evening) {
      g.globalAlpha = evening;
      g.fillStyle = dusk;
      g.fillRect(...area);
      g.globalAlpha = 1;
    }
    g.fillStyle = '#ffffff66';
    g.fill(horizon);
  };
}

function contextOf(canvas: HTMLCanvasElement): Ctx {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('canvas is not supported');
  return g;
}

/** Only the sky, for the leaderboard window. Painted again when the window changes size. */
export function paintSky(canvas: HTMLCanvasElement): void {
  const paint: () => void = createSky(canvas, contextOf(canvas), () => queueMicrotask(() => paint()));
}

export function createPainter(canvas: HTMLCanvasElement): Painter {
  const g = contextOf(canvas);
  const drawSky = createSky(canvas, g);
  const shapes = new Map<string, Path2D>();
  // Prepare every shape up front so no frame has to wait for one.
  for (const n of [1, 2, 3, 4] as const)
    for (let v = 0; v < LOOKS; v++) {
      shapes.set(`${n}-${v}`, cloudPath(body(n, v)));
      spots(n, v);
    }

  const storm = cloudPath(STORM_BODY);
  const sign = cloudPath(SIGN_BODY);

  return {
    draw(game) {
      const now = performance.now() / 1000;
      drawSky(game.last && game.state === 'play' ? clamp01(game.enterT / ENTER_T) : 0);
      // The cards stand alone in the sky: no white cloud behind a white card.
      if (game.state === 'end') return;
      const caught = outlined(game, now);
      const board = (world: World, size: (c: Cloud) => number) => {
        for (const c of world.groups) drawCloud(g, shapes.get(`${c.n}-${c.look}`)!, c, caught.has(c), size(c));
        drawLoop(g, game);
        drawDots(g, world, game.reveal, size);
      };
      if (game.entering) {
        if (game.leaving) {
          board(game.leaving, (c) => leavingSize(game.enterT, c.x));
          drawStorms(g, storm, game.leaving, (x) => stormSize(game) * leavingSize(game.enterT, x));
        }
        board(game.world, (c) => enteringSize(game.enterT, c.x));
      } else board(game.world, () => 1);
      drawStorms(g, storm, game.world, () => stormSize(game));
      if (game.state === 'idle') return drawTitle(g, sign, game, now);
      if (game.guide && !game.line && !game.reveal) drawGuide(g, now);
      // Under the score and the clock, so it never covers them.
      if (game.reveal?.done && game.reveal.kind === 'nine') drawPayoff(g, game.reveal);
      drawStatus(g, game);
      drawPen(g, game);
      if (game.reveal) drawCount(g, game.reveal, game.streak);
    },
  };
}

type Ctx = CanvasRenderingContext2D;

function text(g: Ctx, s: string | number, x: number, y: number, size: number, color = WHITE, align: CanvasTextAlign = 'center'): void {
  g.font = `800 ${size}px system-ui`;
  g.textAlign = align;
  g.lineJoin = 'round';
  g.lineWidth = size / 6;
  g.strokeStyle = '#0b1a3fcc';
  g.strokeText(String(s), x, y);
  g.fillStyle = color;
  g.fillText(String(s), x, y);
}

function trace(g: Ctx, p: readonly Point[], shut: boolean): void {
  g.beginPath();
  p.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
  if (shut) g.closePath();
}

function disc(g: Ctx, { x, y }: Point, r: number, color: string): void {
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = color;
  g.fill();
}

function cloudPath(b: Body): Path2D {
  const p = new Path2D();
  core(b).forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y)));
  p.closePath();
  for (const [x, y, k] of b.puffs) {
    p.moveTo(x + k, y);
    p.arc(x, y, k, 0, 7);
    p.closePath();
  }
  return p;
}

/** A faint bank of clouds along the bottom, pale enough not to look playable. */
function horizonClouds(side: number, bottom: number): Path2D {
  const p = new Path2D();
  for (let x = -20 - 46 * Math.ceil(side / 46); x < W + side + 60; x += 46) {
    const y = bottom + 18 + 14 * Math.sin(x * 0.013);
    const k = 44 + 22 * Math.abs(Math.sin(x * 0.021));
    p.moveTo(x + k, y);
    p.arc(x, y, k, 0, 7);
  }
  return p;
}

/** Clouds with a yellow outline: in the loop, in the count, or in the title demo. */
function outlined({ state, world, reveal, line }: Game, now: number): Set<Cloud> {
  if (state === 'idle') return new Set(now % 5 > 2 ? world.groups.slice(0, 3) : []);
  const dots = reveal ? reveal.got : line ? world.take(line.p).got : [];
  return new Set(dots.map((d) => d.g));
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** 0 to 1 with a small overshoot, so a shape puffs up and settles. */
const puff = (x: number) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
/** The change of boards runs from left to right: old clouds shrink away, then new ones puff up. */
const sweep = (x: number) => (0.24 * ENTER_T * x) / W;
const leavingSize = (t: number, x: number) => 1 - clamp01((t - sweep(x)) / (0.3 * ENTER_T)) ** 2;
const enteringSize = (t: number, x: number) => puff(clamp01((t - 0.28 * ENTER_T - sweep(x)) / (0.48 * ENTER_T)));

function drawCloud(g: Ctx, shape: Path2D, c: Cloud, outline: boolean, size: number): void {
  g.save();
  g.translate(c.x, c.y + 3 * Math.sin(c.rot));
  g.scale(c.born * size, c.born * size);
  if (outline) {
    g.strokeStyle = '#ffc21a';
    g.lineWidth = 14;
    g.lineJoin = 'round';
    g.stroke(shape);
  }
  g.fillStyle = WHITE;
  g.fill(shape);
  g.restore();
}

function drawLoop(g: Ctx, { reveal, line }: Game): void {
  const poly = reveal ? reveal.poly : line?.p;
  if (!poly) return;
  trace(g, poly, true);
  g.fillStyle = '#fff3b030';
  g.fill();
  if (line) {
    // Where the loop would close if the player let go now.
    g.setLineDash([8, 10]);
    g.strokeStyle = '#ffffff55';
    g.lineWidth = 2;
    g.stroke();
    g.setLineDash([]);
  }
  trace(g, poly, !!reveal);
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = NAVY;
  g.lineWidth = 13;
  g.stroke();
  g.strokeStyle = reveal?.done ? { nine: GREEN, near: YELLOW, miss: '#ff6b6b', bad: '#ff6b6b' }[reveal.kind] : YELLOW;
  g.lineWidth = 7;
  g.stroke();
}

function drawDots(g: Ctx, world: World, reveal: Reveal | null, size: (c: Cloud) => number): void {
  for (const d of world.dots) {
    const k = size(d.g);
    const i = reveal ? reveal.got.indexOf(d) : -1;
    const lit = !!reveal && i >= 0 && i < reveal.shown;
    const at = k === 1 ? d : { x: d.g.x + (d.x - d.g.x) * k, y: d.g.y + (d.y - d.g.y) * k };
    disc(g, at, DOT_RADIUS * d.g.born * k * (lit ? 1.35 : 1), lit ? '#1f9d63' : '#3367c2');
  }
}

const stormSize = ({ stormT }: Game) => puff(clamp01(stormT / STORM_IN));

function drawStorms(g: Ctx, shape: Path2D, world: World, sizeAt: (x: number) => number): void {
  for (const s of world.spikes) {
    g.save();
    const size = sizeAt(s.x);
    g.translate(s.x, s.y);
    g.scale(size, size);
    g.fillStyle = STORM;
    g.fill(shape);
    trace(g, BOLT_SHAPE.map(([x, y]) => ({ x, y })), true);
    g.fillStyle = BOLT;
    g.fill();
    g.restore();
  }
}

/** Title screen; the demo draws the practice loop and counts to 9 every five seconds. */
function drawTitle(g: Ctx, sign: Path2D, { log, player }: Game, now: number): void {
  const T = now % 5;
  const n = Math.min(9, Math.floor((T - 2) / 0.17) + 1);
  const drawn = Math.ceil(GUIDE.length * Math.min(1, T / 2));
  trace(g, GUIDE.slice(0, Math.max(2, drawn)), false);
  g.strokeStyle = YELLOW;
  g.lineWidth = 8;
  g.lineCap = g.lineJoin = 'round';
  g.stroke();
  disc(g, GUIDE[Math.max(0, drawn - 1)]!, 16, WHITE);
  if (T > 2) {
    text(g, n, 1140, 500, 180);
    if (n === 9) text(g, 'EXACTLY 9!', 1180, 580, 60, GREEN);
  }
  drawName(g);
  text(g, 'Draw one loop. Catch exactly 9 dots.', W / 2, 184, 40, CREAM);
  g.save();
  g.translate(W / 2, 886);
  g.fillStyle = SIGN;
  g.fill(sign);
  g.restore();
  g.font = '800 44px system-ui';
  g.textAlign = 'center';
  g.fillStyle = NAVY;
  g.fillText('Click to play', W / 2, 866);
  text(g, `Player ${player}`, W - 40, 870, 28, WHITE, 'right');
  const top = ranking(log, Date.now())[0];
  if (top) text(g, `Best today: ${top.score.toLocaleString('en-US')} by ${top.name}`, W - 40, 830, 28, CREAM, 'right');
}

/** The name, with a rope thrown around its last word. */
function drawName(g: Ctx): void {
  const words = TITLE.toUpperCase().split(' ');
  const last = words.pop()!;
  const first = words.join(' ');
  const size = 104;
  g.font = `800 ${size}px system-ui`;
  const [a, b] = [g.measureText(first).width, g.measureText(last).width];
  const gap = 78;
  const left = (W - a - gap - b) / 2;
  text(g, first, left, 112, size, WHITE, 'left');
  text(g, last, left + a + gap, 112, size, WHITE, 'left');
  // A loop a little open at its knot, and the loose end running back under the first word.
  const c = { x: left + a + gap + b / 2, y: 75 };
  const [rx, ry] = [b / 2 + 48, 60];
  const knot = 2.45;
  const rope: Point[] = Array.from({ length: 61 }, (_, i) => {
    const t = knot + 0.12 - (i / 60) * (2 * Math.PI + 0.12);
    return { x: c.x + rx * Math.cos(t), y: c.y + ry * Math.sin(t) };
  });
  const from = rope.at(-1)!;
  for (let i = 1; i <= 30; i++) {
    const t = i / 30;
    const x = from.x + (left + 10 - from.x) * t;
    rope.push({ x, y: from.y + (134 - from.y) * Math.min(1, t * 3) ** 0.7 + 7 * Math.sin(t * 9) * t });
  }
  trace(g, rope, false);
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = NAVY;
  g.lineWidth = ROPE.edge;
  g.stroke();
  g.strokeStyle = YELLOW;
  g.lineWidth = ROPE.width;
  g.stroke();
}

/** The dashed practice loop, with a dot showing the way. */
function drawGuide(g: Ctx, now: number): void {
  g.setLineDash([16, 16]);
  trace(g, GUIDE, true);
  g.strokeStyle = YELLOW;
  g.lineWidth = 6;
  g.stroke();
  g.setLineDash([]);
  disc(g, GUIDE[Math.min(60, Math.floor(((now % 2.4) / 2) * 60))]!, 18, WHITE);
}

/** Score, streak, clock and the hint at the top. */
function drawStatus(g: Ctx, { world, reveal, guide, last, lastT, exact, score, streak, stormT }: Game): void {
  // The result stays secret until the count is over.
  const shown = reveal && !reveal.done ? reveal.before : { score, streak };
  const left = ROUND - world.t;
  text(g, shown.score.toLocaleString('en-US'), 40, 64, 48, WHITE, 'left');
  if (last) text(g, Math.max(0, Math.ceil(lastT)), W - 40, 76, 84, lastT <= 5 ? CORAL : WHITE, 'right');
  else text(g, Math.ceil(left), W - 40, 64, 48, left < 10 ? CORAL : WHITE, 'right');
  if (shown.streak) text(g, `×${shown.streak}`, 40, 112, 36, GREEN, 'left');
  if (reveal) return;
  if (guide) text(g, 'Practice: hold and drag along this loop, 4 + 3 + 2 = 9', W / 2, 64, 44, CREAM);
  else if (last) {
    // Both lines end above the highest cloud of a fresh board.
    text(g, 'LAST LOOP! Everybody help!', W / 2, 42, 42, CREAM);
    text(g, `One loop. Exactly 9 wins ${BONUS}`, W / 2, 77, 28);
  } else if (!exact) text(g, 'Find clouds that add up to exactly 9', W / 2, 64, 40, CREAM);
  else if (stormT > 0 && stormT < STORM_HINT) text(g, 'Avoid the storm clouds!', W / 2, 64, 40, CORAL);
}

/** Ink ring at the pen, the start point, and in practice only the live count. */
function drawPen(g: Ctx, { line, guide, world }: Game): void {
  if (!line) return;
  const pen = line.p.at(-1)!;
  const left = inkLeft(line);
  g.beginPath();
  g.arc(pen.x, pen.y, 26, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
  g.strokeStyle = left < 0.3 ? CORAL : WHITE;
  g.lineWidth = 5;
  g.stroke();
  if (guide) text(g, world.take(line.p).sum, pen.x + 50, pen.y - 30, 64, YELLOW);
  disc(g, line.p[0]!, 14, YELLOW);
}

function drawCount(g: Ctx, r: Reveal, streak: number): void {
  const nine = r.done > 0 && r.kind === 'nine';
  if (nine) {
    const size = nineSize(r);
    text(g, r.shown, r.cx, H / 2 - 26 + 0.36 * size, size);
  } else if (!r.bad) text(g, r.shown, r.cx, H / 2 + 60, r.shown === 8 && !r.done ? 300 : 240);
  if (!r.done) return;
  const short = 9 - r.sum;
  const words = {
    nine: r.last ? `EXACTLY 9!  ${BONUS}` : streak > 1 ? `EXACTLY 9!  ×${streak}` : 'EXACTLY 9!',
    near: short > 0 ? '1 short!' : '1 too many!',
    miss: short > 0 ? `${short} short` : `${-short} too many`,
    bad: 'Zapped!',
  };
  const colors = { nine: GREEN, near: YELLOW, miss: '#ffb0b0', bad: '#ffb0b0' };
  const size = nine ? wordSize(r) : 84;
  // Big words stay on the screen when the loop was near an edge.
  const half = nine ? size * (r.last ? 5.8 : streak > 1 ? 4.5 : 3.3) : 0;
  text(g, words[r.kind], Math.max(half, Math.min(W - half, r.cx)), H - 60, size, colors[r.kind]);
}
