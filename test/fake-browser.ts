/**
 * A tiny browser with a hand-driven clock and seeded randomness. It records what a page paints, plays
 * and shows, so the prototype and the new build can be compared frame by frame. It knows only what
 * those two pages use.
 */
import { vi } from 'vitest';
import type { Point } from '../src/core/geometry';
import { prng } from '../src/core/random';

type Handler = (e: object) => unknown;
const round = (_: string, v: unknown) => (typeof v === 'number' ? +v.toFixed(6) : v);
const json = (v: unknown) => JSON.stringify(v, round);

class Target {
  private handlers = new Map<string, Handler[]>();
  addEventListener = (type: string, run: Handler) =>
    void this.handlers.set(type, [...(this.handlers.get(type) ?? []), run]);
  emit(type: string, e: object): void {
    for (const run of this.handlers.get(type) ?? []) run(e);
  }
}

// ----- Page elements -----

class Element extends Target {
  className = '';
  value = '';
  placeholder = '';
  width = 0;
  height = 0;
  style: Record<string, string> = {};
  onclick: Handler | null = null;
  oninput: Handler | null = null;
  onkeydown: Handler | null = null;
  children: Element[] = [];
  private own = '';
  constructor(private page: { focused: Element | null; paint: Canvas }, readonly tag: string) {
    super();
  }
  set textContent(v: unknown) {
    this.own = String(v);
    this.children = [];
  }
  get lastElementChild(): Element {
    if (!this.children.length) this.append(new Element(this.page, 'b'));
    return this.children.at(-1)!;
  }
  classList = {
    add: (c: string) => this.classList.toggle(c, true),
    remove: (c: string) => this.classList.toggle(c, false),
    toggle: (c: string, on: boolean) => {
      const rest = this.className.split(' ').filter((x) => x && x !== c);
      this.className = [...rest, ...(on ? [c] : [])].join(' ');
    },
  };
  append(child: Element): void {
    this.children.push(child);
  }
  insertRow(): Element {
    this.append(new Element(this.page, 'tr'));
    return this.children.at(-1)!;
  }
  focus = () => void (this.page.focused = this);
  blur = () => void (this.page.focused = this.page.focused === this ? null : this.page.focused);
  setPointerCapture(): void {}
  getBoundingClientRect = () => ({ left: 0, top: 0, width: 1600, height: 900 });
  getContext = () => this.page.paint;
  toString(): string {
    const inside = this.own + this.children.join('');
    return `<${this.tag} ${json([this.className, this.style, this.value, this.placeholder])}>${inside}`;
  }
}
class InputElement extends Element {}

// ----- Canvas: every paint call is written down with the path and the styles that affect it -----

class Path {
  d: unknown[] = [];
  moveTo = (...a: number[]) => void this.d.push('M', ...a);
  lineTo = (...a: number[]) => void this.d.push(this.d.length ? 'L' : 'M', ...a);
  arc = (...a: number[]) => void this.d.push('A', ...a);
  closePath = () => void this.d.push('Z');
}
const pathIds = new Map<string, number>();
/** Prepared shapes are long and never change: a number per distinct shape is enough. */
const shapeId = (p: Path) => {
  const key = json(p.d);
  if (!pathIds.has(key)) pathIds.set(key, pathIds.size);
  return pathIds.get(key)!;
};
const shapeIds = new WeakMap<Path, number>();

export interface Paint {
  op: string;
  at: number[];
  what: unknown;
  style: unknown[];
}

class Canvas extends Path {
  paints: Paint[] = [];
  fillStyle: unknown = '';
  strokeStyle: unknown = '';
  lineWidth = 1;
  lineCap = '';
  lineJoin = '';
  font = '';
  textAlign = '';
  private dash: number[] = [];
  private at: number[] = [];
  private stack: number[][] = [];
  beginPath = () => void (this.d = []);
  setLineDash = (d: number[]) => void (this.dash = d);
  setTransform = (...m: number[]) => void (this.at = m);
  translate = (...m: number[]) => void (this.at = [...this.at, ...m]);
  scale = (...m: number[]) => void (this.at = [...this.at, ...m]);
  save = () => void this.stack.push(this.at);
  restore = () => void (this.at = this.stack.pop() ?? []);
  createLinearGradient = (...a: number[]) => {
    const stops: unknown[] = [a];
    return { stops, addColorStop: (...s: unknown[]) => void stops.push(s) };
  };
  fill = (p?: Path) => this.add('fill', this.shape(p), [this.fillStyle]);
  stroke = (p?: Path) => this.add('stroke', this.shape(p), this.pen());
  measureText = (s: string) => ({ width: s.length * 60 });
  fillRect = (...a: number[]) => this.add('fill', a, [this.fillStyle]);
  fillText = (s: unknown, ...a: number[]) => this.add('text', [String(s), ...a], [this.fillStyle, this.font, this.textAlign]);
  strokeText = (s: unknown, ...a: number[]) => this.add('text', [String(s), ...a], [...this.pen(), this.font, this.textAlign]);
  private pen = () => [this.strokeStyle, this.lineWidth, this.lineJoin, this.lineCap, this.dash];
  private shape(p?: Path): unknown {
    if (!p) return [...this.d];
    if (!shapeIds.has(p)) shapeIds.set(p, shapeId(p));
    return `shape ${shapeIds.get(p)}`;
  }
  private add(op: string, what: unknown, style: unknown[]): void {
    this.paints.push({ op, at: this.at, what, style });
  }
}

// ----- Sound: each source is written down with everything it is connected to -----

class Param {
  events: unknown[] = [];
  constructor(public value: number, private note: (line: string) => void) {}
  setValueAtTime = (...a: number[]) => void this.events.push('set', ...a);
  linearRampToValueAtTime = (...a: number[]) => void this.events.push('linear', ...a);
  exponentialRampToValueAtTime = (...a: number[]) => void this.events.push('exp', ...a);
  setTargetAtTime = (...a: number[]) => this.note(`target ${json(a)}`);
  toJSON = () => [this.value, ...this.events];
}
type Node = Record<string, unknown> & { out: unknown[] };

function audioContext(clock: () => number, note: (line: string) => void) {
  return class {
    sampleRate = 4000;
    state = 'suspended';
    destination = { kind: 'speakers' };
    get currentTime() {
      return clock() / 1000;
    }
    resume = async () => void (this.state = 'running');
    createBuffer = (channels: number, length: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      const toJSON = () => data.map((c) => c.reduce((s, v, i) => s + v * (i % 97), 0));
      return { getChannelData: (c: number) => data[c], toJSON };
    };
    private node(kind: string, ...params: string[]): Node {
      const node: Node = { kind, out: [] };
      for (const p of params) node[p] = new Param(0, (line) => note(`${kind}.${p} ${line}`));
      node.connect = (to: unknown) => (node.out.push(to), to);
      node.start = (...a: number[]) => void (node.started = a);
      node.stop = (...a: number[]) => {
        node.stopped = a;
        note(json(node));
      };
      return node;
    }
    createGain = () => this.node('gain', 'gain');
    createBiquadFilter = () => this.node('filter', 'frequency', 'Q');
    createStereoPanner = () => this.node('panner', 'pan');
    createConvolver = () => this.node('echo');
    createDynamicsCompressor = () => this.node('compressor', 'threshold', 'ratio', 'attack', 'release');
    createOscillator = () => this.node('tone', 'frequency', 'detune');
    createBufferSource = () => this.node('noise');
  };
}

// ----- The browser -----

export class FakeBrowser {
  /** One line per frame painted, sound played, page change and write to storage. */
  readonly record: string[] = [];
  /** What the last frame painted. */
  frame: Paint[] = [];
  private now = 0;
  private readonly elements = new Map<string, Element>();
  private readonly events = new Target();
  private readonly page = { focused: null as Element | null, paint: new Canvas() };
  private frames: ((now: number) => void)[] = [];
  private timers: { run: () => void; every: number; due: number }[] = [];
  private shown = '';

  constructor(html: string, readonly storage: Map<string, string>, private start: number, hash = '', search = '') {
    for (const [, tag, id] of html.matchAll(/<(\w+)[^>]*? id="([\w-]+)"/g))
      this.elements.set(id!, new (tag === 'input' ? InputElement : Element)(this.page, tag!));
    const note = (line: string) => void this.record.push(line);
    const clock = () => this.now;
    const today = () => this.start + this.now;
    const body = new Element(this.page, 'body');
    this.elements.set('body', body);
    const globals: Record<string, unknown> = {
      document: {
        body, title: '', fullscreenElement: null,
        documentElement: { requestFullscreen: () => note('full screen') },
        getElementById: (id: string) => this.elements.get(id) ?? null,
        createElement: (tag: string) => new Element(this.page, tag),
      },
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: unknown) => {
          storage.set(k, String(v));
          note(`store ${k} ${v}`);
        },
      },
      window: { open: (...a: string[]) => note(`open ${json(a)}`) },
      navigator: { clipboard: { writeText: async (s: string) => note(`copy ${s}`) } },
      location: { hash, search, href: `http://booth/${hash}` },
      performance: { now: clock },
      Date: class extends Date {
        constructor(...a: [] | [number]) {
          super(a[0] ?? today());
        }
        static override now = today;
      },
      innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1,
      addEventListener: this.events.addEventListener,
      requestAnimationFrame: (run: (now: number) => void) => this.frames.push(run),
      setInterval: (run: () => void, every: number) => this.timers.push({ run, every, due: this.now + every }),
      AudioContext: audioContext(clock, note),
      Path2D: Path,
      HTMLInputElement: InputElement,
    };
    for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value);
    vi.spyOn(Math, 'random').mockImplementation(prng(2026));
  }

  close(): void {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }

  el(id: string): Element {
    const found = this.elements.get(id);
    if (!found) throw new Error(`no element #${id}`);
    return found;
  }

  /** Let time pass at 60 frames per second. */
  wait(seconds: number): void {
    for (let i = Math.round(seconds * 60); i > 0; i--) {
      this.now += 1000 / 60;
      for (const t of this.timers)
        if (this.now >= t.due) {
          t.due += t.every;
          t.run();
        }
      this.page.paint.paints = [];
      for (const run of this.frames.splice(0)) run(this.now);
      this.frame = this.page.paint.paints;
      this.record.push(json(this.frame));
      const shown = [...this.elements].map(([id, e]) => `${id} ${e}`).join('\n');
      const focus = [...this.elements].find(([, e]) => e === this.page.focused)?.[0];
      if (shown + focus !== this.shown) this.record.push((this.shown = shown + focus));
    }
  }

  pointer(type: 'down' | 'move' | 'up' | 'cancel', at: Point, via: Point[] = []): void {
    const spot = (p: Point) => ({ clientX: p.x, clientY: p.y, pointerId: 1 });
    const coalesced = via.length ? [...via, at].map(spot) : [];
    const e = { ...spot(at), getCoalescedEvents: () => coalesced };
    this.el('c').emit(`pointer${type}`, e);
    this.events.emit(`pointer${type}`, e);
  }

  click(id: string): void {
    this.events.emit('pointerdown', {});
    this.el(id).onclick?.({});
  }

  key(key: string): void {
    const target = this.page.focused;
    target?.onkeydown?.({ key });
    this.events.emit('keydown', { key, target });
  }

  type(id: string, value: string): void {
    this.el(id).value = value;
    this.el(id).oninput?.({});
  }
}
