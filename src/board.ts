import { TITLE } from './config';
import { dayOf, ranking } from './core/ranking';
import { loadLog, type Round } from './storage';

/** How long the newest score stays highlighted on the second screen (ms). */
const FRESH = 35_000;

/**
 * Fill a list with today's `n` best rounds. The round that ended at `mark` is highlighted;
 * when it ranks lower, it takes the last row.
 */
export function fillTop(list: HTMLElement, log: readonly Round[], n: number, mark: number): void {
  const top = ranking(log, Date.now());
  const mine = top.findIndex((r) => r.at === mark);
  const rows = top.slice(0, n).map((round, i) => ({ round, i }));
  if (mine >= n) rows.splice(n - 1, 1, { round: top[mine]!, i: mine });
  list.textContent = '';
  for (const { round, i } of rows) {
    const li = document.createElement('li');
    li.className = i === mine ? 'me' : '';
    for (const value of [i + 1, round.name, round.score.toLocaleString('en-US')]) {
      const cell = document.createElement('span');
      cell.textContent = String(value);
      li.append(cell);
    }
    list.append(li);
  }
  if (!rows.length) {
    const li = document.createElement('li');
    li.textContent = 'No scores yet. Be the first!';
    list.append(li);
  }
}

/** The #board window: only the leaderboard, for a second monitor. Reads this computer's storage. */
export function runBoard(screen: HTMLElement, list: HTMLElement): void {
  document.title = `Leaderboard · ${TITLE}`;
  document.body.classList.add('tv');
  let seen = '';
  const refresh = () => {
    const log = loadLog();
    const now = Date.now();
    const fresh = log.findLast((r) => r.at && now - r.at < FRESH)?.at ?? 0;
    const key = dayOf(now) + fresh + JSON.stringify(log);
    if (key === seen) return;
    seen = key;
    fillTop(list, log, 10, fresh);
  };
  refresh();
  setInterval(refresh, 500);
  screen.onclick = () =>
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
}
