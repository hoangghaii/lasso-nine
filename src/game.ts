import { area, MIN_AREA, type Point } from './core/geometry';
import { judgeLast, LAST_CANDIDATES, LAST_HOLD, LAST_LOOP, LAST_RESULT_T, LAST_T } from './core/last-loop';
import { hideDay, hideRound } from './core/ranking';
import { ENTER_T, OpeningSearch } from './core/opening';
import { HOLD, judge, MAX_STREAK, revealPlan, type RevealPlan, type Verdict } from './core/scoring';
import { DRAW_T, guideWorld, ROUND, W, World, type Catch } from './core/world';
import { newLine, type Line } from './input';
import * as screens from './screens';
import type { Panel } from './screens';
import type { Mood, Sound } from './sound';
import { loadLog, saveLog, type Round } from './storage';

/** Title, playing (practice or real round), end screen. */
export type State = 'idle' | 'play' | 'end';

/** The count after a loop is closed. */
export interface Reveal extends Catch, Verdict {
  /** Score and streak to show until the result is out. */
  before: { score: number; streak: number };
  poly: readonly Point[];
  plan: RevealPlan;
  /** The count of the Last Loop. */
  last: boolean;
  /** Size of the payoff for exactly 9, 1 to 5. */
  level: number;
  t: number;
  /** Dots lit so far. */
  shown: number;
  /** When the result came out, 0 before that. */
  done: number;
  /** Where the big number stands. */
  cx: number;
}

/** Seconds the end screen waits for the next player. */
const END_T = 30;
/** Seconds without input before an abandoned round or menu returns to the title. */
const IDLE_T = 15;
const PANEL_T = 45;
/** Seconds the result stays on screen. The Last Loop has its own. */
export const RESULT_T = 0.9;

function median(values: readonly number[]): number {
  const b = [...values].sort((x, y) => x - y);
  const n = b.length;
  return n ? (b[(n - 1) >> 1]! + b[n >> 1]!) / 2 : 0;
}

const nextPlayer = (log: readonly Round[]) => (log.at(-1)?.player ?? 0) + 1;

export class Game {
  state: State = 'idle';
  world = guideWorld();
  /** The old board, while a new one takes its place. */
  leaving: World | null = null;
  /** Seconds since the new board started to appear. */
  enterT = ENTER_T;
  /** Seconds since the storms appeared, 0 before that. */
  stormT = 0;
  /** True during practice. */
  guide = false;
  /** True during the Last Loop. */
  last = false;
  /** Seconds left to start the Last Loop. */
  lastT = LAST_T;
  line: Line | null = null;
  reveal: Reveal | null = null;
  score = 0;
  streak = 0;
  exact = 0;
  log = loadLog();
  player = nextPlayer(this.log);
  /** End time of the round just played; it identifies the player's row. */
  mine = 0;
  panel: Panel | null = null;

  /** This player's opening board, searched during the title and practice. */
  private opening = new OpeningSearch();
  /** The board of the Last Loop, searched during the real round. */
  private lastBoard = new OpeningSearch(undefined, LAST_CANDIDATES);
  private best = 0;
  private loops = 0;
  private skipped = false;
  /** Seconds spent not drawing before each counted loop. */
  private waits: number[] = [];
  private waitT = 0;
  private idleT = 0;
  private endT = 0;
  private panelT = 0;
  /** The panel to return to from the log or the leaderboard. */
  private from: Panel | null = null;

  /** `playtest` unlocks the playtest log. */
  constructor(readonly sound: Sound, readonly playtest = false) {}

  /** A new board is on its way in: no clock, no drawing. */
  get entering(): boolean {
    return this.enterT < ENTER_T;
  }

  // ----- Drawing a loop -----

  /** Pointer down. True when a new line starts. */
  press(at: Point): boolean {
    this.sound.wake();
    this.idleT = 0;
    if (this.state === 'idle') this.start();
    else if (this.state === 'play' && !this.reveal && !this.entering) {
      if (!this.line) {
        this.line = newLine(at);
        return true;
      }
      this.close(this.line.p);
    }
    return false;
  }

  /** Judge a finished loop. Loops that are tiny or empty are ignored. */
  close(poly: readonly Point[]): void {
    this.line = null;
    if (area(poly) < MIN_AREA) return;
    const caught = this.world.take(poly);
    if (!caught.sum && !caught.bad) return;
    const before = { score: this.score, streak: this.streak };
    const { last } = this;
    const verdict = (last ? judgeLast : judge)(caught, this.streak);
    if (this.guide) verdict.pts = verdict.streak = 0;
    else {
      this.loops++;
      this.waits.push(this.waitT);
      if (verdict.kind === 'nine') this.exact++;
    }
    this.waitT = 0;
    this.sound.shut();
    this.score += verdict.pts;
    this.streak = verdict.streak;
    this.best = Math.max(this.best, this.streak);
    caught.got.sort((a, b) => a.g.x - b.g.x);
    const centre = poly.reduce((s, p) => s + p.x, 0) / poly.length;
    this.reveal = {
      ...caught, ...verdict, before, poly,
      plan: revealPlan(caught.sum, caught.bad, last ? LAST_HOLD : HOLD),
      last, level: last ? MAX_STREAK : Math.max(1, verdict.streak),
      t: 0, shown: 0, done: 0,
      cx: Math.max(360, Math.min(W - 360, centre)),
    };
  }

  // ----- Round flow -----

  private start(): void {
    this.state = 'play';
    this.guide = true;
    this.skipped = false;
    this.world = guideWorld();
    this.score = this.streak = this.best = this.exact = this.loops = 0;
    this.idleT = this.waitT = 0;
    this.waits = [];
    this.line = this.reveal = null;
    this.sound.start();
  }

  skipPractice(): void {
    if (!this.guide) return;
    this.skipped = true;
    this.enterRound();
  }

  /** From practice to the opening board. */
  private enterRound(): void {
    this.guide = false;
    this.changeBoard(this.opening.take());
  }

  /**
   * The 60 s are over: a line in progress goes with the old board. The idle time starts again, so 9 s
   * without a loop never count as an abandoned round.
   */
  private enterLast(): void {
    this.last = true;
    this.lastT = LAST_T;
    this.changeBoard(this.lastBoard.take());
  }

  private changeBoard(world: World): void {
    this.leaving = this.world;
    this.world = world;
    this.enterT = 0;
    this.line = this.reveal = null;
    this.idleT = this.waitT = 0;
  }

  /** The round is over: save the score at once, before a name is typed. */
  private finish(): void {
    this.state = 'end';
    this.line = this.reveal = null;
    this.endT = END_T;
    this.sound.end(this.exact > 0);
    this.log = loadLog();
    this.mine = Date.now();
    const { player, exact, loops, best, score, skipped, mine: at } = this;
    const wait = +median(this.waits).toFixed(1);
    const round = { player, name: `Player ${player}`, exact, loops, best, score, wait, skipped, at };
    this.log.push(round);
    saveLog(this.log);
    screens.showEnd(this.log, round);
  }

  rename(name: string): void {
    this.endT = END_T;
    this.log = loadLog();
    const round = this.log.find((r) => r.at === this.mine);
    if (!round) return;
    round.name = name.trim() || `Player ${round.player}`;
    saveLog(this.log);
    screens.showEndTop(this.log, this.mine);
  }

  /** Ignored in the first second, when the player may still be drawing. */
  next(): void {
    if ((this.state === 'end' && this.endT < END_T - 1) || screens.typedName()) this.toIdle();
  }

  toIdle(): void {
    this.log = loadLog();
    this.player = nextPlayer(this.log);
    this.mine = 0;
    this.state = 'idle';
    this.world = guideWorld();
    this.leaving = null;
    this.enterT = ENTER_T;
    this.stormT = 0;
    this.opening = new OpeningSearch();
    this.last = false;
    this.lastBoard = new OpeningSearch(undefined, LAST_CANDIDATES);
    this.line = this.reveal = null;
    screens.hideEnd();
  }

  // ----- Staff -----

  /** Take one round off today's list. */
  removeRound(at: number): void {
    this.rewriteLog(hideRound(loadLog(), at));
  }

  clearToday(): void {
    this.rewriteLog(hideDay(loadLog(), Date.now()));
  }

  private rewriteLog(log: Round[]): void {
    this.log = log;
    saveLog(log);
    if (this.state === 'end') screens.showPlace(log, this.mine);
  }

  // ----- Menu and panels -----

  /** Open a panel, which pauses the game, or close it with null. */
  show(panel: Panel | null): void {
    if (panel && !this.panel) this.line = null;
    this.panel = panel;
    this.panelT = 0;
    screens.showPanel(panel, this);
  }

  showFrom(panel: Panel, from: Panel | null): void {
    this.from = from;
    this.show(panel);
  }

  back(): void {
    this.show(this.from);
  }

  toggle(panel: 'log' | 'board'): void {
    if (panel === 'log' && !this.playtest) return;
    if (this.panel === panel) this.back();
    else this.showFrom(panel, this.panel === 'menu' ? 'menu' : null);
  }

  escape(): void {
    if (this.panel && this.panel !== 'menu') this.back();
    else this.show(this.panel ? null : 'menu');
  }

  touchPanel(): void {
    this.panelT = 0;
  }

  setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
    screens.showSoundLabels(this);
  }

  setMusicOn(on: boolean): void {
    this.sound.setMusicOn(on);
    screens.showSoundLabels(this);
  }

  // ----- Every frame -----

  update(dt: number): void {
    if (!this.panel && (this.state === 'idle' || this.guide)) this.opening.search();
    else if (LAST_LOOP && !this.panel && this.state === 'play' && !this.last) this.lastBoard.search();
    if (!this.panel && this.state === 'play' && this.world.spikes.length) this.stormT += dt;
    if (this.panel) this.updatePanel(dt);
    else if (this.state === 'idle') this.world.bob(dt);
    else if (this.state === 'end') this.updateEnd(dt);
    else if (this.reveal) this.updateReveal(this.reveal, dt);
    else if (this.entering) this.updateEnter(dt);
    else this.updatePlay(dt);
    screens.showSkip(this.state === 'play' && this.guide && !this.reveal && !this.panel);
    this.sound.music(this.mood(), this.state === 'play' && !this.guide && (this.last || ROUND - this.world.t < 10));
  }

  private updatePanel(dt: number): void {
    // The playtest log may stay open.
    if (this.panel === 'log') return;
    this.panelT += dt;
    if (this.panelT > PANEL_T) {
      this.show(null);
      this.toIdle();
    }
  }

  private updateEnd(dt: number): void {
    this.endT -= dt;
    if (this.endT < 0) this.toIdle();
    else screens.showWait(this.endT);
  }

  private updateReveal(r: Reveal, dt: number): void {
    r.t += dt;
    if (this.guide || r.last) this.world.bob(dt);
    else this.world.step(dt, true);
    while (r.shown < r.plan.times.length && r.t >= r.plan.times[r.shown]!) {
      r.shown++;
      this.sound.count(r.shown, r.got[r.shown - 1]!.g.x, r.last ? LAST_HOLD : HOLD);
    }
    if (!r.done && r.t >= r.plan.done) {
      r.done = r.t;
      this.sound.result(r.kind, r.level);
    }
    if (r.done && r.t > r.done + (r.last ? LAST_RESULT_T : RESULT_T)) {
      if (this.guide) return this.enterRound();
      if (r.last) return this.finish();
      this.world.remove(r.got);
      this.reveal = null;
    }
  }

  private updateEnter(dt: number): void {
    this.enterT += dt;
    this.leaving?.bob(dt);
    this.world.bob(dt);
    if (!this.entering) this.leaving = null;
  }

  private updatePlay(dt: number): void {
    const { world, line } = this;
    if (this.guide) world.bob(dt);
    else if (this.last) {
      world.bob(dt);
      if (!line) this.lastT = this.countDown(this.lastT, dt);
    } else {
      this.countDown(ROUND - world.t, dt);
      world.t += dt;
      world.step(dt, !!line);
    }
    if (line) {
      this.idleT = 0;
      line.t += dt;
      const inside = [...new Set(world.take(line.p).got.map((d) => d.g))];
      if (inside.length > line.clouds) {
        line.clouds = inside.length;
        this.sound.lit(inside.length, inside.at(-1)!.x);
      }
      if (line.t > DRAW_T) this.close(line.p);
    } else {
      this.waitT += dt;
      this.idleT += dt;
      if (this.idleT > IDLE_T) this.toIdle();
    }
    if (this.state !== 'play' || this.reveal) return;
    if (this.last) {
      if (this.lastT <= 0) this.finish();
    } else if (this.world.t >= ROUND) {
      if (LAST_LOOP) this.enterLast();
      else this.finish();
    }
  }

  /** Seconds left after this frame; the last five are heard. */
  private countDown(before: number, dt: number): number {
    const left = Math.ceil(before);
    if (left <= 6 && left > 1 && Math.ceil(before - dt) < left) this.sound.tick(left - 1);
    return before - dt;
  }

  private mood(): Mood {
    if (this.state === 'idle') return 'off';
    if (this.state === 'end' || this.panel) return 'low';
    if (this.reveal) return this.reveal.done ? 'on' : 'hush';
    return this.line ? 'dim' : 'on';
  }
}
