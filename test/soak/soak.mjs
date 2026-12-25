// npm run build && npm run soak
// 200 rounds in a row on the production build in a real Chrome, with a fast clock; then one round at
// normal speed on the same page to measure the frame rate.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve, sleep, startChrome } from './chrome.mjs';

const ROUNDS = Number(process.argv[2] ?? 200);
const FIRST = Math.min(20, Math.floor(ROUNDS / 2));
const server = await serve(fileURLToPath(new URL('../../dist', import.meta.url)));
const chrome = await startChrome();
// Stopped by hand: still close our own Chrome and delete its profile.
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void chrome.close().then(() => process.exit(130)));
/** A page that gives no answer is a failure, not something to wait for. */
const answer = (promise, what) =>
  Promise.race([promise, sleep(60_000).then(() => { throw new Error(`no answer from the page for 60 s: ${what}`); })]);
const problems = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) problems.push(what);
};
try {
  const page = await chrome.firstPage();
  await page.call('Page.addScriptToEvaluateOnNewDocument', {
    source: readFileSync(new URL('./player.js', import.meta.url), 'utf8'),
  });
  await page.go(server.url);
  const memory = async () => {
    for (let i = 0; i < 3; i++) await page.call('HeapProfiler.collectGarbage');
    const { metrics } = await page.call('Performance.getMetrics');
    const of = (name) => metrics.find((m) => m.name === name).value;
    return { heap: of('JSHeapUsedSize') / 1e6, nodes: of('Nodes'), listeners: of('JSEventListeners') };
  };
  /** Play until so many rounds are done, then rest on the title. */
  const until = async (rounds) => {
    await answer(page.run(`void (__soak.stopAfter = ${rounds})`), 'start');
    let before = -1;
    let stuck = 0;
    for (;;) {
      const done = await answer(page.run('__soak.rounds'), `round ${before + 1}`);
      if (done >= rounds) break;
      stuck = done === before ? stuck + 1 : 0;
      if (stuck > 60) throw new Error(`stuck in round ${done + 1}: ${page.errors.join('; ')}`);
      before = done;
      await sleep(1000);
    }
    await sleep(3000); // let the last notes end
  };

  const began = Date.now();
  let early;
  let late;
  let [frames, since] = [0, began];
  for (let n = Math.min(FIRST, ROUNDS); ; n = Math.min(n + 20, ROUNDS)) {
    await until(n);
    late = await answer(memory(), 'memory');
    early ??= late;
    const total = await page.run('__soak.frames');
    const now = Date.now();
    const [sounding, notes] = await page.run('__soak.sounds()');
    if (sounding) check(false, `${sounding} notes never ended`);
    console.log(`round ${n}: ${((now - began) / 1000).toFixed(0)} s, ${Math.round((1000 * (total - frames)) / (now - since))} frames computed per second, ${late.heap.toFixed(2)} MB, ${late.nodes} nodes, ${notes} notes played`);
    [frames, since] = [total, now];
    if (n >= ROUNDS) break;
  }
  const seconds = (Date.now() - began) / 1000;
  const show = (m) => `${m.heap.toFixed(2)} MB, ${m.nodes} nodes, ${m.listeners} listeners`;
  const stats = await page.run(`JSON.stringify({ ...__soak, gaps: 0 })`).then(JSON.parse);
  const log = JSON.parse(await page.run(`localStorage.getItem('nine-log-v3')`));
  console.log(`${ROUNDS} rounds in ${seconds.toFixed(0)} s; ${stats.practised} with practice, ${stats.loops} loops, ${log.reduce((s, r) => s + r.exact, 0)} exact 9s`);
  console.log(`after round ${FIRST}: ${show(early)}\nafter round ${ROUNDS}: ${show(late)}`);
  check(log.length === ROUNDS, `${log.length} rounds stored`);
  check(new Set(log.map((r) => r.at)).size === ROUNDS && log.every((r, i) => r.player === i + 1), 'every round stored once, players numbered 1 to ' + ROUNDS);
  check(late.heap <= 1.2 * early.heap, `memory ${(late.heap / early.heap).toFixed(3)} times the early value (limit 1.2)`);

  await page.run(`__soak.slowDown(); void (__soak.stopAfter = ${ROUNDS + 1})`);
  for (let i = 0; i < 240 && (await page.run('__soak.rounds')) <= ROUNDS; i++) await sleep(1000);
  const gaps = (await page.run('__soak.gaps')).sort((a, b) => a - b);
  const total = gaps.reduce((s, x) => s + x, 0);
  const fps = (1000 * gaps.length) / total;
  console.log(`one round at normal speed: ${(total / 1000).toFixed(0)} s, ${fps.toFixed(1)} frames per second, 99% of gaps under ${gaps[Math.floor(gaps.length * 0.99)].toFixed(1)} ms, longest ${gaps.at(-1).toFixed(1)} ms, canvas ${await page.run('document.getElementById("c").width')} px wide`);
  check(total > 60_000 && fps > 55, 'about 60 frames per second or more');
  check(page.errors.length === 0, `${page.errors.length} errors ${page.errors.slice(0, 5).join('; ')}`);
} finally {
  await chrome.close();
  server.close();
}
process.exit(problems.length ? 1 : 0);
