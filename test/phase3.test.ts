/** Booth features: staff tools, storage that fails, the hidden playtest log, wide and tall windows, the booth file. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { hideDay, hideRound, ranking } from '../src/core/ranking';
import { viewOf } from '../src/core/view';
import { H, W } from '../src/core/world';
import { inline } from '../scripts/inline';
import { FakeBrowser } from './fake-browser';

const NOON = new Date(2027, 0, 5, 12).getTime();
const LOG = 'nine-log-v3';
const round = (player: number, name: string, score: number, minutesAgo: number) => ({
  player, name, exact: 1, loops: 3, best: 1, score, wait: 1.5, skipped: false, at: NOON - minutesAgo * 60_000,
});
const stored = (...rounds: object[]) => new Map([[LOG, JSON.stringify(rounds)]]);

let b: FakeBrowser;
/** The whole page, as a visitor opens it. `prepare` can break things before the game starts. */
async function open(storage = new Map<string, string>(), { hash = '', search = '', prepare = () => {} } = {}) {
  b = new FakeBrowser(html, storage, NOON, hash, search);
  prepare();
  vi.resetModules();
  await import('../src/main');
  b.wait(0.1);
}
afterEach(() => b?.close());

const plain = (id: string) => b.el(id).toString().replace(/<.*?>/g, '|').replace(/\|+/g, '|');
const texts = () => b.frame.filter((p) => p.op === 'text').map((p) => (p.what as [string])[0]);
const saved = () => JSON.parse(b.storage.get(LOG)!) as (ReturnType<typeof round> & { hidden?: boolean })[];
const isOn = (id: string) => b.el(id).className.split(' ').includes('on');
/** The button in row `i` of the staff list. */
const removeRow = (i: number) => {
  const row = (b.el('staff-rows') as unknown as { children: { children: { onclick: ((e: object) => void) | null }[] }[] }).children[i]!;
  row.children.at(-1)!.onclick!({});
};
/** Skip practice and let the round run out, with a tiny ignored loop now and then. */
function playRound(): void {
  b.pointer('down', { x: 800, y: 850 });
  b.pointer('up', { x: 800, y: 850 });
  b.click('skip');
  for (let i = 0; i < 80 && !isOn('end'); i++) {
    if (i % 10 === 9) {
      b.pointer('down', { x: 800, y: 40 });
      b.wait(0.4);
      b.pointer('up', { x: 800, y: 40 });
    }
    b.wait(1);
  }
  expect(isOn('end')).toBe(true);
}

describe('staff tools', () => {
  const twoMais = () => stored(round(1, 'Mai', 2700, 50), round(2, 'An', 1800, 40), round(3, 'Mai', 900, 30));

  it('list name, score and time, and remove exactly the chosen round, not its namesake', async () => {
    await open(twoMais());
    b.click('open');
    b.click('staff-open');
    expect(plain('staff-rows')).toBe('|Mai|2,700|11:10|Remove|An|1,800|11:20|Remove|Mai|900|11:30|Remove');
    removeRow(2);
    expect(isOn('staff-ask')).toBe(true);
    expect(plain('staff-question')).toBe("|Remove Mai, 900 points at 11:30, from today's list?");
    expect(saved().some((r) => r.hidden)).toBe(false);
    b.click('staff-yes');
    expect(saved().map((r) => !!r.hidden)).toEqual([false, false, true]);
    expect(plain('staff-rows')).toBe('|Mai|2,700|11:10|Remove|An|1,800|11:20|Remove');
  });

  it('do nothing after "No", after Escape, or when the menu is forgotten', async () => {
    await open(twoMais());
    const before = b.storage.get(LOG);
    b.click('open');
    b.click('staff-open');
    removeRow(0);
    b.click('staff-no');
    expect(isOn('staff-list')).toBe(true);
    b.click('staff-clear');
    b.key('Escape');
    expect(isOn('menu')).toBe(true);
    // The old question is gone: "Yes" has nothing left to do.
    b.click('staff-open');
    b.click('staff-yes');
    b.click('staff-clear');
    b.wait(46);
    expect(isOn('staff')).toBe(false);
    expect(b.storage.get(LOG)).toBe(before);
  });

  it('clear today only; rounds stay stored and player numbers go on', async () => {
    const yesterday = { ...round(1, 'Old', 5000, 0), at: NOON - 30 * 3_600_000 };
    await open(stored(yesterday, round(2, 'Mai', 2700, 50), { ...round(3, 'Nil', 0, 20) }));
    expect(texts()).toContain('Best today: 2,700 by Mai');
    b.click('open');
    b.click('staff-open');
    b.click('staff-clear');
    expect(plain('staff-question')).toContain('1 score');
    b.click('staff-yes');
    expect(saved().map((r) => !!r.hidden)).toEqual([false, true, true]);
    expect(plain('staff-rows')).toBe("|Today's list is empty.");
    expect(b.el('staff-clear').style.display).toBe('none');
    b.key('Escape');
    b.key('Escape');
    b.wait(0.1);
    expect(texts().some((t) => t.startsWith('Best today'))).toBe(false);
    expect(texts()).toContain('Player 4');
  });

  it('update the end screen that is open, and a later name does not bring a round back', async () => {
    await open(twoMais());
    playRound();
    expect(plain('endtop')).toContain('An');
    b.click('open');
    b.click('staff-open');
    removeRow(1);
    b.click('staff-yes');
    expect(plain('endtop')).not.toContain('An');
    b.key('Escape');
    b.key('Escape');
    b.type('name', 'Bo');
    expect(plain('endtop')).not.toContain('An');
    expect(saved().filter((r) => r.hidden).map((r) => r.name)).toEqual(['An']);
  });

  it('reach the #board window within 1 s', async () => {
    const storage = twoMais();
    await open(storage, { hash: '#board' });
    expect(plain('tvtop')).toContain('An');
    storage.set(LOG, JSON.stringify(hideRound(JSON.parse(storage.get(LOG)!), NOON - 40 * 60_000)));
    b.wait(1);
    expect(plain('tvtop')).toBe('|1|Mai|2,700|2|Mai|900');
    storage.set(LOG, JSON.stringify(hideDay(JSON.parse(storage.get(LOG)!), NOON)));
    b.wait(1);
    expect(plain('tvtop')).toContain('No scores yet');
  });

  it('show names as text', async () => {
    await open(stored(round(1, '<img src=x>', 900, 5)));
    b.click('open');
    b.click('staff-open');
    expect(b.el('staff-rows').toString()).toContain('<img src=x>');
  });

  it('core: hiding leaves the given log alone', () => {
    const log = [round(1, 'A', 900, 1), round(2, 'B', 900, 2)];
    const copy = structuredClone(log);
    expect(ranking(hideRound(log, log[0]!.at), NOON).map((r) => r.name)).toEqual(['B']);
    expect(ranking(hideDay(log, NOON), NOON)).toEqual([]);
    expect(log).toEqual(copy);
  });
});

describe('end screen', () => {
  it('tells players outside the top their rank, and keeps their row in the list', async () => {
    const log = Array.from({ length: 12 }, (_, i) => round(i + 1, `P${i + 1}`, 90_000 - i * 900, 60 - i));
    await open(stored(...log));
    playRound();
    // Give the round a score, as if it had been earned: rank 13 of 13.
    const all = saved();
    all.at(-1)!.score = 300;
    b.storage.set(LOG, JSON.stringify(all));
    b.click('open');
    b.click('staff-open');
    removeRow(11);
    b.click('staff-yes');
    expect(plain('rank')).toBe('|#12 today');
    expect(plain('endtop')).toMatch(/\|7\|P7\|84,600\|12\|Player 13\|300$/);
  });
});

describe('storage that fails', () => {
  it.each([
    ['not JSON', '{oops'],
    ['not a list', '{"a":1}'],
    ['a list with rubbish', JSON.stringify([null, 5, { score: 'x' }, round(4, 'Mai', 900, 5)])],
  ])('%s: the game plays and saves, and the damaged log is put aside', async (_, broken) => {
    await open(new Map([[LOG, broken]]));
    playRound();
    expect(saved().at(-1)!.score).toBe(0);
    expect(saved().length).toBe(broken.includes('Mai') ? 2 : 1);
    expect(b.storage.get('nine-log-broken')).toBe(broken);
  });

  it('blocked completely: rounds are kept until the page is closed, and staff can see it', async () => {
    const refuse = () => {
      throw new Error('denied');
    };
    await open(new Map(), {
      prepare: () => vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse }),
    });
    b.key('m');
    for (const player of [1, 2]) {
      expect(texts()).toContain(`Player ${player}`);
      playRound();
      b.type('name', 'Mai');
      b.wait(1.5);
      b.click('next');
      b.wait(0.1);
    }
    expect(texts()).toContain('Player 3');
    b.click('open');
    b.click('staff-open');
    expect(plain('staff-warning')).toContain('Scores cannot be saved');
  });

  it('full: catches up as soon as there is room, also with rounds from another window', async () => {
    let full = true;
    const storage = stored(round(1, 'Mai', 900, 5));
    await open(storage, {
      prepare: () =>
        vi.stubGlobal('localStorage', {
          getItem: (k: string) => storage.get(k) ?? null,
          setItem: (k: string, v: string) => {
            if (full) throw new DOMException('full', 'QuotaExceededError');
            storage.set(k, v);
          },
        }),
    });
    playRound();
    b.type('name', 'An');
    expect(saved().length).toBe(1);
    storage.set(LOG, JSON.stringify([...saved(), round(7, 'Else', 600, 1)]));
    full = false;
    b.type('name', 'Anh');
    expect(saved().map((r) => r.name).sort()).toEqual(['Anh', 'Else', 'Mai']);
    b.click('open');
    b.click('staff-open');
    expect(plain('staff-warning')).toBe('|');
  });
});

describe('playtest log', () => {
  it('is out of reach without ?playtest', async () => {
    await open();
    b.key('l');
    b.key('L');
    expect(isOn('log')).toBe(false);
    b.click('open');
    expect(b.el('rounds').style.display).toBe('none');
    b.key('l');
    expect(isOn('log')).toBe(false);
  });

  it('opens with ?playtest', async () => {
    await open(new Map(), { search: '?playtest' });
    b.key('l');
    expect(isOn('log')).toBe(true);
    b.key('l');
    b.click('open');
    expect(b.el('rounds').style.display).not.toBe('none');
  });
});

describe('windows that are not 16:9', () => {
  const size = (width: number, height: number) => () => {
    vi.stubGlobal('innerWidth', width);
    vi.stubGlobal('innerHeight', height);
    b.el('c').getBoundingClientRect = () => ({ left: 0, top: 0, width, height });
  };

  it.each([[1600, 900], [1280, 918], [1920, 800], [1024, 1366]])('%i x %i: sky everywhere, playfield whole and centred', async (width, height) => {
    await open(new Map(), { prepare: size(width, height) });
    const { scale, side, above } = viewOf(width, height);
    expect(Math.min(side, above)).toBeCloseTo(0, 9);
    const [x, y, w, h] = b.frame[0]!.what as [number, number, number, number];
    const [kx, , , ky, dx, dy] = b.frame[0]!.at as [number, number, number, number, number, number];
    const canvas = b.el('c');
    expect([x * kx + dx, y * ky + dy]).toEqual([expect.closeTo(0, 6), expect.closeTo(0, 6)]);
    expect([w * kx, h * ky]).toEqual([expect.closeTo(canvas.width, 6), expect.closeTo(canvas.height, 6)]);
    expect([parseFloat(canvas.style.width!), parseFloat(canvas.style.height!)]).toEqual([
      expect.closeTo(width, 6), expect.closeTo(height, 6),
    ]);
    expect(W * scale).toBeLessThanOrEqual(width + 1e-6);
    expect(H * scale).toBeLessThanOrEqual(height + 1e-6);
  });

  it('a line that leaves the playfield and comes back stays one line without jumps', async () => {
    const [width, height] = [1280, 918];
    await open(new Map(), { prepare: size(width, height) });
    const { scale, side, above } = viewOf(width, height);
    const at = (x: number, y: number) => ({ x: (x + side) * scale, y: (y + above) * scale });
    b.pointer('down', at(800, 850));
    b.pointer('up', at(800, 850));
    b.click('skip');
    b.wait(0.7);
    // Up into the sky above the playfield, sideways, and down again.
    const path = [...Array.from({ length: 21 }, (_, i) => [700, 100 - i * 10]), ...Array.from({ length: 20 }, (_, i) => [710 + i * 10, -100]), ...Array.from({ length: 20 }, (_, i) => [900, -90 + i * 10])] as [number, number][];
    expect(at(700, -100).y).toBeGreaterThan(0);
    b.pointer('down', at(...path[0]!));
    for (const p of path.slice(1)) b.pointer('move', at(...p));
    b.wait(1 / 60);
    const line = b.frame.filter((p) => p.op === 'stroke' && p.style[0] === '#ffd34d' && p.style[1] === 7).at(-1)!;
    const d = (line.what as (string | number)[]).filter((v) => typeof v === 'number') as number[];
    expect(d.length / 2).toBe(path.length);
    path.forEach(([x, y], i) => {
      expect(d[2 * i]).toBeCloseTo(x, 6);
      expect(d[2 * i + 1]).toBeCloseTo(y, 6);
    });
  });
});

describe('booth file', () => {
  const page = '<head>\n  <script type="module" crossorigin src="./assets/a.js"></script>\n  <link rel="stylesheet" crossorigin href="./assets/a.css">\n</head><body><p>hi</p></body>';

  it('holds the script and the styles itself, whatever characters they contain', () => {
    const files: Record<string, string> = { 'assets/a.js': 'x="$& </script> <!--";', 'assets/a.css': 'p{color:red}' };
    const out = inline(page, (path) => files[path]!);
    expect(out).toContain('<style>\np{color:red}</style>');
    expect(out).toContain('x="$& <\\/script> <\\!--";');
    expect(out.match(/<\/script>/g)!.length).toBe(1);
    expect(out.indexOf('<script')).toBeGreaterThan(out.indexOf('<p>hi</p>'));
    expect(out).not.toMatch(/\.\/assets/);
  });

  it('refuses a page that still needs another file', () => {
    expect(() => inline(page.replace('stylesheet', 'preload'), () => 'x')).toThrow();
  });
});

describe('title', () => {
  it('shows the new name and no old one', async () => {
    await open();
    expect(texts()).toEqual(expect.arrayContaining(['LASSO', 'NINE', 'Click to play', 'Player 1']));
    expect(html + JSON.stringify(b.record)).not.toMatch(/nine in the loop/i);
  });
});
