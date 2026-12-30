/**
 * Plays the same rounds in the prototype and in the new build, with the same clock, randomness and
 * hand movements, and compares every frame, sound, page change and stored score.
 *
 * Left out, because Phase 2 changed it on purpose (each has its own test elsewhere):
 * - the opening board and the change of boards: both builds go straight to the same random board;
 * - the drawing of spikes and storms, and the two texts that name them;
 * - the size of the 9 and its words after an exact 9, and the rings and sparks around it;
 * - the numbers on the end screen, with their markup and style.
 *
 * And because Phase 3 changed it on purpose:
 * - on the title: the name with its rope, the other words and the "Click to play" cloud. The board and
 *   the demo loop with its count are still compared;
 * - behind the end screen: only the sky is painted now;
 * - markup and style of the end screen, the leaderboards and the staff tools. What they say is still compared;
 * - the playtest log needs ?playtest, so the new build is opened with it.
 *
 * The Last Loop is turned off here, with the search for its board: the prototype ends at 60 s.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import newHtml from '../index.html?raw';
import oldHtml from '../reference/prototype-v3.html?raw';
import newCss from '../src/style.css?raw';
import { inPoly, type Point } from '../src/core/geometry';
import { GUIDE, INK } from '../src/core/world';
import { FakeBrowser } from './fake-browser';
import { ROPE, SIGN } from '../src/draw';
import { RING, SPARK } from '../src/payoff';
import { combos, dist, grow, perimeter } from './loops';

const NOON = new Date(2027, 0, 5, 12).getTime();
/** Replace one exact piece of the prototype, in memory only. */
function patch(source: string, from: string, to: string): string {
  if (source.split(from).length !== 2) throw new Error(`not found exactly once: ${from}`);
  return source.replace(from, to);
}
const oldScript = patch(
  oldHtml.split('<script>')[1]!.split('</script>')[0]!,
  'world.remove(r.got);guide=false;',
  'if(guide)world=new World();else world.remove(r.got);guide=false;',
);

const builds = {
  prototype: { html: oldHtml, run: async () => void new Function(oldScript)() },
  game: {
    html: newHtml,
    run: async () => {
      vi.resetModules();
      vi.doMock('../src/core/opening', async () => {
        const { World } = await import('../src/core/world');
        return { ENTER_T: 0, OpeningSearch: class { search() {} take = () => new World(); } };
      });
      vi.doMock('../src/core/last-loop', async (original) => ({
        ...(await original<typeof import('../src/core/last-loop')>()), LAST_LOOP: false,
      }));
      await import('../src/main');
    },
  },
};
type Build = keyof typeof builds;

let open: FakeBrowser | null = null;
async function visit(build: Build, storage = new Map<string, string>(), start = NOON, hash = '') {
  open?.close();
  open = new FakeBrowser(builds[build].html, storage, start, hash, build === 'game' ? '?playtest' : '');
  await builds[build].run();
  return open;
}
afterEach(() => {
  open?.close();
  open = null;
  vi.doUnmock('../src/core/opening');
  vi.doUnmock('../src/core/last-loop');
});

// ----- A player who looks at the screen -----

interface Seen extends Point {
  n: number;
}

const STORM = '#2a3350';
const BOLT = '#ffdf3d';

/** Clouds with their dot count, and spikes or storms, read from the last frame. */
function look(b: FakeBrowser): { clouds: Seen[]; spikes: Point[] } {
  const clouds = b.frame
    .filter((p) => p.op === 'fill' && p.style[0] === '#fff' && p.at.length === 10)
    .map((p) => ({ x: p.at[6]!, y: p.at[7]!, n: 0 }));
  for (const p of b.frame) {
    if (p.style[0] !== '#3367c2') continue;
    const [, x, y] = p.what as [string, number, number];
    clouds.reduce((a, c) => (dist(c, { x, y }) < dist(a, { x, y }) ? c : a)).n++;
  }
  const spikes = b.frame
    .filter((p) => p.style[0] === '#ff5a5a' || p.style[0] === STORM)
    .map((p) => {
      if (p.style[0] === STORM) return { x: p.at[6]!, y: p.at[7]! };
      const d = p.what as (string | number)[];
      // Opposite points of the star.
      return { x: (Number(d[1]) + Number(d[25])) / 2, y: (Number(d[2]) + Number(d[26])) / 2 };
    });
  return { clouds, spikes };
}

/** A loop that catches exactly `sum` dots and no spike. */
function findLoop(b: FakeBrowser, sum: number): Point[] {
  const { clouds, spikes } = look(b);
  for (const size of [1, 2, 3, 4, 5])
    for (const set of combos(clouds, size, sum)) {
      const loop = grow(set, 60);
      const inside = clouds.filter((c) => inPoly(loop, c.x, c.y));
      if (inside.length === size && !spikes.some((s) => inPoly(loop, s.x, s.y)) && perimeter(loop) < INK - 100)
        return loop;
    }
  throw new Error(`no loop for ${sum}`);
}

/** Clouds drift, so a sum that is out of reach now is there a moment later. */
function waitForLoop(b: FakeBrowser, sum: number): Point[] {
  for (let i = 0; i < 20; i++)
    try {
      return findLoop(b, sum);
    } catch {
      b.wait(0.5);
    }
  return findLoop(b, sum);
}

const circle = (c: Point, r: number) =>
  Array.from({ length: 24 }, (_, i) => ({
    x: c.x + r * Math.cos((i * Math.PI) / 12),
    y: c.y + r * Math.sin((i * Math.PI) / 12),
  }));

/** Hold and drag along the points, one per frame, then let go. */
function drag(b: FakeBrowser, path: readonly Point[]): void {
  b.pointer('down', path[0]!);
  path.slice(1).forEach((p, i) => {
    const before = path[i]!;
    const half = { x: (p.x + before.x) / 2, y: (p.y + before.y) / 2 };
    b.pointer('move', p, i % 3 ? [] : [half]);
    b.wait(1 / 60);
  });
  b.pointer('up', path.at(-1)!);
}

const texts = (b: FakeBrowser) => b.frame.filter((p) => p.op === 'text').map((p) => (p.what as [string])[0]);

/** Draw a loop for `sum`, check the words shown after the count, and wait until play goes on. */
function catchSum(b: FakeBrowser, sum: number, words: string): void {
  drag(b, waitForLoop(b, sum));
  for (let i = 0; i < 30 && !texts(b).includes(words); i++) b.wait(0.1);
  expect(texts(b)).toContain(words);
  b.wait(1.5);
}

function finishRound(b: FakeBrowser): void {
  for (let i = 0; i < 80 && !b.el('end').className.includes('on'); i++) {
    // A tiny ignored loop now and then keeps the round from being abandoned.
    if (i % 10 === 9) drag(b, circle({ x: 800, y: 40 }, 12));
    b.wait(1);
  }
  expect(b.el('end').className).toBe('on');
}

// ----- What gets played -----

/** Practice, then a full round with every kind of result, the end screen and "Next player". */
function fullRound(b: FakeBrowser): void {
  b.wait(5.5); // one whole title demo
  b.pointer('down', { x: 800, y: 850 });
  b.pointer('up', { x: 800, y: 850 });
  b.wait(1);
  expect(b.el('skip').className).toBe('on');
  drag(b, GUIDE);
  b.wait(4);
  expect(texts(b)).toContain('Find clouds that add up to exactly 9');

  catchSum(b, 9, 'EXACTLY 9!');
  catchSum(b, 9, 'EXACTLY 9!  ×2');
  catchSum(b, 8, '1 short!');
  catchSum(b, 10, '1 too many!');
  catchSum(b, 4, '5 short');
  catchSum(b, 11, '2 too many');

  // Ignored: a loop around nothing, and one that is too small.
  drag(b, circle({ x: 800, y: 60 }, 45));
  drag(b, circle({ x: 800, y: 60 }, 12));
  b.wait(0.5);

  // Click mode: a quick click, move without holding, click again.
  const loop = waitForLoop(b, 9).slice(0, -2);
  b.pointer('down', loop[0]!);
  b.wait(0.05);
  b.pointer('up', loop[0]!);
  for (const p of loop.slice(1)) {
    b.pointer('move', p);
    b.wait(1 / 60);
  }
  b.pointer('down', loop.at(-1)!);
  b.wait(3.2);

  // Crossing the line, running out of ink, and running out of time.
  drag(b, [{ x: 500, y: 300 }, { x: 1000, y: 300 }, { x: 1000, y: 700 }, { x: 700, y: 700 }, { x: 700, y: 200 }]);
  b.wait(3.5);
  drag(b, Array.from({ length: 60 }, (_, i) => ({ x: 200 + i * 20, y: i % 2 ? 250 + i : 700 - i })));
  b.wait(3.5);
  b.pointer('down', { x: 400, y: 300 });
  for (const p of [{ x: 900, y: 300 }, { x: 900, y: 700 }]) b.pointer('move', p);
  b.wait(6.5);
  b.pointer('up', { x: 900, y: 700 });
  b.wait(3.5);
  b.pointer('down', { x: 400, y: 300 });
  b.pointer('cancel', { x: 400, y: 300 });

  // From second 40: catch a spike.
  for (let i = 0; i < 40 && !look(b).spikes.length; i++) {
    if (i % 10 === 9) drag(b, circle({ x: 800, y: 40 }, 12));
    b.wait(1);
  }
  b.wait(2);
  drag(b, circle(look(b).spikes[0]!, 90));
  b.wait(0.5);
  expect(texts(b).some((t) => t === 'Spiked!' || t === 'Zapped!')).toBe(true);
  finishRound(b);

  // Too early to leave, then a name, then the next player.
  b.click('next');
  b.wait(0.5);
  expect(b.el('end').className).toBe('on');
  b.type('name', ' <b>Mai</b>');
  b.wait(1);
  b.type('name', '  Mai ');
  b.wait(1);
  b.click('next');
  b.wait(1);
  expect(b.el('end').className).toBe('');
  expect(texts(b)).toContain('Player 2');
  expect(texts(b).some((t) => /^Best today: .* by Mai$/.test(t))).toBe(true);
}

/** Skip practice, every menu and key, both ways to be sent back to the title, Enter and the 30 s wait. */
async function menusAndIdling(b: FakeBrowser): Promise<void> {
  const start = () => {
    b.pointer('down', { x: 800, y: 850 });
    b.wait(0.5);
    b.click('skip');
    b.wait(2);
  };
  start();
  expect(b.el('skip').className).toBe('');

  // Opening the menu drops the line and stops the clock.
  b.pointer('down', { x: 300, y: 300 });
  b.pointer('move', { x: 500, y: 300 });
  b.wait(0.2);
  const clock = () => texts(b).find((t) => /^\d\d$/.test(t));
  const before = clock();
  b.click('open');
  b.wait(5);
  expect(clock()).toBe(before);
  for (const id of ['sound', 'music', 'music', 'sound', 'board-open', 'popout', 'board-back', 'rounds', 'copy', 'back', 'resume']) {
    b.click(id);
    await Promise.resolve().then(() => {}).then(() => {}); // let the clipboard answer
    b.wait(0.5);
  }
  for (const key of ['m', 'M', 'b', 'b', 'l', 'Escape', 'Escape', 'b', 'Escape', 'l', 'l', 'Escape', 'x']) {
    b.key(key);
    b.wait(0.3);
  }
  b.click('music');
  b.wait(1);
  b.click('quit');
  b.wait(1);
  expect(texts(b)).toContain('Click to play');

  // Forgotten menu: 45 s.
  start();
  b.key('Escape');
  b.wait(44);
  expect(b.el('menu').className).toContain('on');
  b.wait(2);
  expect(b.el('menu').className).not.toContain('on');
  expect(texts(b)).toContain('Click to play');

  // Walked away during play: 15 s, nothing saved.
  const saved = b.storage.get('nine-log-v3');
  start();
  b.wait(12);
  expect(texts(b)).not.toContain('Click to play');
  b.wait(2);
  expect(texts(b)).toContain('Click to play');
  expect(b.storage.get('nine-log-v3')).toBe(saved);

  // Score 0, Enter after typing.
  start();
  finishRound(b);
  expect(b.el('rank').toString()).toContain('Not on the board yet');
  b.type('name', 'An');
  b.key('Enter');
  b.wait(1);
  expect(b.el('end').className).toBe('');

  // Nobody types: back to the title after 30 s.
  start();
  catchSum(b, 9, 'EXACTLY 9!');
  finishRound(b);
  b.wait(29);
  expect(b.el('end').className).toBe('on');
  b.wait(2);
  expect(b.el('end').className).toBe('');
}

/** Elements that only one of the two pages has. */
const OTHER_ELEMENTS = /^(stats|exact|streak|decision|precision|staff[a-z-]*) <.*\n/gm;
const TITLE_WORDS = /^(NINE IN THE LOOP|LASSO|NINE|Draw one loop\. Catch|Click to play|Player \d+$|Best today: )/;

type Painted = { op: string; what: unknown; style: unknown[] };
/** A frame of the title without its words, rope and sign. */
function titleBoard(line: string): string {
  return JSON.stringify(
    (JSON.parse(line) as Painted[]).filter(({ op, what, style }) => {
      if (op === 'text') return !TITLE_WORDS.test(String((what as unknown[])[0]));
      return style[0] !== SIGN && style[1] !== ROPE.edge && style[1] !== ROPE.width;
    }),
  );
}

/** The whole record without the parts that Phases 2 and 3 changed on purpose. */
function comparable(record: readonly string[]): string[] {
  let ended = false;
  return record.map((line, i) => {
    if (!line.startsWith('[{"op"')) return unchanged(line);
    // The page of a frame is written down right after it, when it changed.
    const page = record[i + 1];
    if (page?.startsWith('c <canvas')) ended = /^end <div \["on"/m.test(page);
    if (ended) return JSON.stringify((JSON.parse(line) as Painted[]).slice(0, 2));
    return line.includes('Click to play') ? titleBoard(line) : unchanged(line);
  });
}

/** One line of a record without the parts that Phase 2 changed on purpose. */
function unchanged(line: string): string {
  if (!line.startsWith('[{"op"')) return line.replace(OTHER_ELEMENTS, '');
  const storm = /#ff5a5a|#2a3350|Avoid the |Spiked!|Zapped!/.test(line);
  const nine = line.includes('EXACTLY 9!');
  if (!storm && !nine) return line;
  const paints = JSON.parse(line) as { what: unknown; style: unknown[] }[];
  return JSON.stringify(
    paints.filter(({ what, style }) => {
      const color = String(style[0]);
      const words = String((what as unknown[])[0]);
      if (['#ff5a5a', STORM, BOLT].includes(color) || /^(Avoid the |Spiked!|Zapped!)/.test(words)) return false;
      return !nine || !(color.startsWith(RING) && color.length === 9 || color.startsWith(SPARK) || /^(9$|EXACTLY 9!)/.test(words));
    }),
  );
}

/** Fails at the first difference with a short message instead of printing megabytes. */
function expectSameRecord(game: string[], prototype: string[]): void {
  const i = prototype.findIndex((line, k) => line !== game[k]);
  if (i >= 0) {
    const [a, b] = [prototype[i]!, game[i] ?? ''];
    let k = 0;
    while (k < a.length && a[k] === b[k]) k++;
    const near = (s: string) => s.slice(Math.max(0, k - 150), k + 150);
    expect.fail(`line ${i} of ${prototype.length} differs\nprototype: ${near(a)}\ngame:      ${near(b)}`);
  }
  expect(game.length).toBe(prototype.length);
}

async function compare(play: (b: FakeBrowser) => void | Promise<void>, storage: () => Map<string, string>, hash = '') {
  const records: string[][] = [];
  for (const build of ['prototype', 'game'] as const) {
    const b = await visit(build, storage(), NOON, hash);
    await play(b);
    // The prototype also sizes the canvas in the #board window, where the leaderboard covers it.
    const record = comparable(b.record);
    records.push(hash ? record.map((line) => line.replace(/^c <canvas .*$/m, '')) : record);
  }
  expect(records[0]!.length).toBeGreaterThan(100);
  expectSameRecord(records[1]!, records[0]!);
  return records[1]!;
}

const round = (player: number, score: number, minutesAgo: number) => ({
  player, name: `Guest ${player}`, exact: 1, loops: 3, best: 1, score, wait: 1.5, skipped: false,
  at: NOON - minutesAgo * 60_000,
});
const busyDay = () =>
  new Map([['nine-log-v3', JSON.stringify(Array.from({ length: 12 }, (_, i) => round(i + 1, 900 * (i + 2), 60 - i)))]]);

describe('plays like the prototype', () => {
  it('a full round: practice, every result, click mode, name, next player', async () => {
    const record = await compare(fullRound, () => new Map());
    expect(record.some((line) => line.includes('"kind":"tone"'))).toBe(true);
  });

  it('skip practice, menus, keys, idling, Enter', async () => {
    await compare(menusAndIdling, busyDay);
  });

  it('#board window: new scores within 1 s, newest highlighted, then not', async () => {
    await compare(
      (b) => {
        const list = b.el('tvtop');
        expect(list.toString()).toContain('No scores yet');
        b.wait(2);
        const log = [round(1, 900, -0.05)];
        b.storage.set('nine-log-v3', JSON.stringify(log));
        b.wait(1);
        expect(list.toString()).toContain('Guest 1');
        expect(list.toString()).toContain('"me"');
        log[0]!.name = 'Mai';
        b.storage.set('nine-log-v3', JSON.stringify(log));
        b.wait(1);
        expect(list.toString()).toContain('Mai');
        b.wait(36);
        expect(list.toString()).not.toContain('"me"');
        b.el('tv').onclick?.({});
      },
      () => new Map(),
      '#board',
    );
  });

  it('same markup and styles for everything Phase 3 did not redesign', () => {
    const squeeze = (s: string) => s.replace(/\s+/g, ' ').replace(/> /g, '>').replace(/ </g, '<').trim();
    const parts = (html: string) => {
      const page = squeeze(html);
      const cut = (from: string, to: string) => page.split(from)[1]!.split(to)[0]!;
      return {
        top: cut('<body>', '<div id="end">'),
        menu: cut('<div id="menu"', '<button id="staff-open">').split('</p></div></div>')[0],
        log: cut('<div id="log"', '<div id="board"'),
        board: cut('<div id="board"', '</div></div>'),
      };
    };
    const [now, before] = [parts(newHtml), parts(oldHtml)];
    expect(now.menu!.endsWith('</p>')).toBe(true);
    expect({ ...now, menu: now.menu }).toEqual({ ...before, menu: `${before.menu}</p>` });

    const rules = (css: string) =>
      new Map(
        [...css.replace(/\/\*.*?\*\//gs, '').replace(/\s+/g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)].map(
          ([, name, body]) => [name!, body!.replace(/;$/, '')],
        ),
      );
    const old = rules(oldHtml.split('<style>')[1]!.split('</style>')[0]!);
    const current = rules(newCss);
    const redesigned = [
      '#end', '#end>div', '#rank', '#stats', '#wait', '#endlabel', '#name',
      '#tv', '#tvh1', '#tvol', '#tvli', '#tvp',
    ];
    for (const name of redesigned) expect(old.has(name)).toBe(true);
    for (const [name, body] of old) if (!redesigned.includes(name)) expect(`${name} ${current.get(name)}`).toBe(`${name} ${body}`);
  });
});
