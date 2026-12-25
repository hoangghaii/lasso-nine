// Runs inside the page, injected before the game: a clock that can run fast, and a player who only
// sees what is painted and only uses the pointer and the page's own buttons. Never part of a build.
(() => {
  const real = {
    now: performance.now.bind(performance), date: Date.now, frame: requestAnimationFrame.bind(window),
    capture: Element.prototype.setPointerCapture,
  };
  const STEP = 1000 / 30;
  let fast = true;
  let time = 0;
  /** Set when the clock goes back to normal speed. */
  let since = 0;
  const started = new Date().setHours(6, 0, 0, 0);
  const now = () => (fast ? time : time + real.now() - since);
  performance.now = now;
  Date.now = () => Math.round(started + now());
  const RealDate = Date;
  window.Date = class extends RealDate {
    constructor(...a) {
      super(...(a.length ? a : [Date.now()]));
    }
  };
  window.Date.now = RealDate.now;

  let queue = [];
  const gaps = [];
  let last = 0;
  window.requestAnimationFrame = (run) => queue.push(run);
  const tick = () => {
    const runs = queue;
    queue = [];
    for (const run of runs) run(now());
    window.__soak.frames++;
    play();
  };
  const loop = () => {
    const begin = real.now();
    if (fast) {
      do {
        time += STEP;
        tick();
      } while (fast && real.now() - begin < 14);
    } else {
      if (last) gaps.push(begin - last);
      last = begin;
      tick();
    }
    // Fast: hand the thread back after every batch. Waiting for the next painted frame instead would
    // keep the thread busy all the time on a 120 Hz screen, and the page would stop answering.
    if (fast) setTimeout(loop, 0);
    else real.frame(loop);
  };
  addEventListener('load', () => real.frame(loop));

  // Sound keeps real time. With the clock running fast, two minutes of notes would pile up in one second,
  // so then every note is shortened as much as the time around it. All of them are still made and played.
  const N = AudioScheduledSourceNode.prototype;
  const { start, stop } = N;
  const near = (node, at) => {
    const t = node.context.currentTime;
    return fast ? t + Math.max(0, at - t) / 100 : at;
  };
  let sounding = 0;
  let notes = 0;
  N.start = function (at = 0, ...rest) {
    notes++;
    sounding++;
    this.addEventListener('ended', () => sounding--, { once: true });
    return start.call(this, near(this, at), ...rest);
  };
  N.stop = function (at = 0) {
    return stop.call(this, near(this, at));
  };
  // Made-up pointers cannot be captured; nothing else is changed.
  Element.prototype.setPointerCapture = function (id) {
    if (id !== 77) real.capture.call(this, id);
  };

  // ----- Eyes: clouds, dots and storms of one painted frame, in playfield units -----
  const C = CanvasRenderingContext2D.prototype;
  let seen = null;
  let words = [];
  const { fill, arc, fillText } = C;
  let lastArc = null;
  C.arc = function (x, y, ...rest) {
    if (seen) lastArc = { x, y };
    return arc.call(this, x, y, ...rest);
  };
  C.fill = function (...a) {
    if (seen) {
      const color = this.fillStyle;
      if (a[0] instanceof Path2D) {
        const m = this.getTransform();
        const v = view();
        const k = this.canvas.width / (innerWidth / v.scale);
        const at = { x: m.e / k - v.side, y: m.f / k - v.above, n: 0 };
        if (color === '#ffffff') seen.clouds.push(at);
        if (color === '#2a3350') seen.storms.push(at);
      } else if (color === '#3367c2') seen.dots.push(lastArc);
    }
    return fill.apply(this, a);
  };
  C.fillText = function (s, ...a) {
    words.push(String(s));
    return fillText.call(this, s, ...a);
  };
  const view = () => {
    const scale = Math.min(innerWidth / 1600, innerHeight / 900);
    return { scale, side: (innerWidth / scale - 1600) / 2, above: (innerHeight / scale - 900) / 2 };
  };

  // ----- Hands -----
  const $ = (id) => document.getElementById(id);
  const point = (type, { x, y }) => {
    const v = view();
    $('c').dispatchEvent(new PointerEvent(type, {
      clientX: (x + v.side) * v.scale, clientY: (y + v.above) * v.scale, pointerId: 77, bubbles: true,
    }));
  };

  // ----- Head -----
  let seed = 9;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const inside = (p, { x, y }) => {
    let hit = false;
    p.forEach((a, i) => {
      const b = p.at(i - 1);
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    });
    return hit;
  };
  function hull(points) {
    const s = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    const half = (list) => {
      const o = [];
      for (const c of list) {
        while (o.length > 1) {
          const [q, p] = o.slice(-2);
          if ((p.x - q.x) * (c.y - q.y) - (p.y - q.y) * (c.x - q.x) > 0) break;
          o.pop();
        }
        o.push(c);
      }
      return o.slice(0, -1);
    };
    return [...half(s), ...half(s.reverse())];
  }
  const sets = (a, n, sum) =>
    n === 0 ? (sum === 0 ? [[]] : [])
      : a.flatMap((c, i) => (c.n > sum ? [] : sets(a.slice(i + 1), n - 1, sum - c.n).map((z) => [c, ...z])));
  function findLoop({ clouds, dots, storms }, sum) {
    for (const d of dots) clouds.reduce((a, c) => (Math.hypot(c.x - d.x, c.y - d.y) < Math.hypot(a.x - d.x, a.y - d.y) ? c : a)).n++;
    for (const n of [2, 3, 4])
      for (const set of sets(clouds, n, sum)) {
        const p = hull(set.flatMap((c) => Array.from({ length: 12 }, (_, i) => ({ x: c.x + 60 * Math.cos((i * Math.PI) / 6), y: c.y + 60 * Math.sin((i * Math.PI) / 6) }))));
        const length = p.reduce((s, a, i) => s + Math.hypot(a.x - p.at(i - 1).x, a.y - p.at(i - 1).y), 0);
        if (length < 2400 && clouds.filter((c) => inside(p, c)).length === n && !storms.some((s) => inside(p, s))) return p;
      }
    return null;
  }
  /** Points about 40 units apart, back to the start. */
  const walk = (p) =>
    [...p, p[0]].flatMap((b, i, all) => {
      const a = all[i - 1];
      if (!a) return [b];
      const n = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 40));
      return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * (k + 1)) / n, y: a.y + ((b.y - a.y) * (k + 1)) / n }));
    });
  const GUIDE = Array.from({ length: 40 }, (_, i) => ({ x: 760 + 270 * Math.sin((i * Math.PI) / 20), y: 450 - 240 * Math.cos((i * Math.PI) / 20) }));

  const soak = (window.__soak = {
    frames: 0, rounds: 0, stopAfter: 0, loops: 0, exact: 0, practised: 0, gaps,
    sounds: () => [sounding, notes],
    /** Same page, normal clock. */
    slowDown() {
      since = real.now();
      last = 0;
      fast = false;
    },
  });
  let path = null;
  let due = 0;
  let ending = false;
  function play() {
    const painted = words;
    words = [];
    // A look lasts one frame, also when the round ends in that frame.
    const looked = seen;
    seen = null;
    if (path) {
      // One point per 1/30 s, whatever the frame rate.
      if (now() < due) return;
      due = now() + STEP * 0.99;
      const p = path.shift();
      if (p) point('pointermove', p);
      if (!path.length) {
        point('pointerup', p);
        path = null;
        due = now() + 1000 + 2500 * random();
      }
      return;
    }
    if (now() < due) return;
    if ($('end').classList.contains('on')) {
      if (!ending) {
        ending = true;
        $('name').value = `Bot ${(soak.rounds % 90) + 1}`;
        $('name').dispatchEvent(new Event('input', { bubbles: true }));
        due = now() + 1500;
      } else {
        ending = false;
        soak.rounds++;
        $('next').click();
        due = now() + 500 + 3000 * random();
      }
      return;
    }
    if (painted.includes('Click to play')) {
      if (soak.stopAfter && soak.rounds >= soak.stopAfter) return;
      point('pointerdown', { x: 800, y: 860 });
      point('pointerup', { x: 800, y: 860 });
      due = now() + 700;
      return;
    }
    const draw = (p) => {
      path = walk(p);
      point('pointerdown', path[0]);
    };
    if ($('skip').classList.contains('on')) {
      if (random() < 0.5) {
        $('skip').click();
        due = now() + 800;
      } else {
        soak.practised++;
        draw(GUIDE);
      }
      return;
    }
    // During a count the big number is on the screen and no hint; just wait for the next free moment.
    if (!looked) {
      seen = { clouds: [], dots: [], storms: [] };
      return;
    }
    const p = findLoop(looked, random() < 0.8 ? 9 : 5 + Math.floor(8 * random()));
    if (p) {
      soak.loops++;
      draw(p);
    } else due = now() + 200;
  }
})();
