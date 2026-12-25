/** The HTML parts: end screen, menu, playtest log, leaderboard panel. */
import { fillTop } from './board';
import { ranking } from './core/ranking';
import type { Game } from './game';
import { bindStaff, showStaff } from './staff';
import type { Round } from './storage';

export type Panel = 'menu' | 'log' | 'board' | 'staff';

export function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`missing element #${id}`);
  return found as T;
}
const nameField = () => el<HTMLInputElement>('name');
const percent = (r: Pick<Round, 'exact' | 'loops'>) => (r.loops ? Math.round((100 * r.exact) / r.loops) : 0);

// ----- End screen -----

export const typedName = (): string => nameField().value;

export function showEnd(log: readonly Round[], round: Round & { at: number }): void {
  const { score, exact, loops, best, wait, player, at } = round;
  el('score').textContent = score.toLocaleString('en-US');
  el('exact').textContent = `${exact} of ${loops}`;
  el('streak').textContent = String(best);
  el('decision').textContent = loops ? `${wait.toFixed(1)} s` : '–';
  el('precision').textContent = loops ? `${percent(round)}%` : '–';
  showPlace(log, at);
  nameField().value = '';
  nameField().placeholder = `Player ${player}`;
  el('end').classList.add('on');
  nameField().focus();
}

/** The player's rank, also outside the top rows, and the list. */
export function showPlace(log: readonly Round[], mine: number): void {
  const place = ranking(log, Date.now()).findIndex((r) => r.at === mine);
  el('rank').textContent =
    place < 0 ? 'Not on the board yet' : place ? `#${place + 1} today` : 'Best score today!';
  showEndTop(log, mine);
}

export const showEndTop = (log: readonly Round[], mine: number): void => fillTop(el('endtop'), log, 8, mine);

export function showWait(seconds: number): void {
  el('wait').textContent = `Next player in ${Math.ceil(seconds)} s`;
}

export function hideEnd(): void {
  nameField().blur();
  el('end').classList.remove('on');
}

export const showSkip = (on: boolean): void => void el('skip').classList.toggle('on', on);

// ----- Panels -----

export function showPanel(panel: Panel | null, game: Game): void {
  for (const id of ['menu', 'log', 'board', 'staff'] as const) el(id).classList.toggle('on', id === panel);
  if (panel === 'menu') {
    showSoundLabels(game);
    if (!game.playtest) el('rounds').style.display = 'none';
    el('quit').style.display = game.state === 'idle' ? 'none' : '';
    el('resume').textContent = game.state === 'play' ? 'Resume' : 'Close';
    el('resume').focus();
  } else if (panel === 'log') {
    fillLog(game.log);
    el('copy').textContent = 'Copy';
    el('back').focus();
  } else if (panel === 'board') {
    fillTop(el('boardtop'), game.log, 10, game.mine);
    el('board-back').focus();
  } else if (panel === 'staff') {
    showStaff(game);
    el('staff-back').focus();
  } else el('open').blur();
}

export function showSoundLabels({ sound }: Game): void {
  el('sound').lastElementChild!.textContent = sound.muted ? 'Off' : 'On';
  el('music').lastElementChild!.textContent = sound.musicOn ? 'On' : 'Off';
}

const LOG_HEAD = [
  'Player', 'Name', 'Practice', 'Exact 9s', 'Loops', 'Hit rate', 'Hesitation (s)', 'Best streak', 'Score',
];
const logRows = (log: readonly Round[]): string[][] => [
  LOG_HEAD,
  ...log.map((r) =>
    [
      r.player, r.name || '', r.skipped === undefined ? '' : r.skipped ? 'Skipped' : 'Done',
      r.exact, r.loops, `${percent(r)}%`, r.wait, r.best, r.score,
    ].map(String),
  ),
];

function fillLog(log: readonly Round[]): void {
  const box = el('rows');
  box.textContent = '';
  el('copy').style.display = log.length ? '' : 'none';
  if (!log.length) {
    const p = document.createElement('p');
    p.textContent = 'No rounds yet. Finished rounds will show up here.';
    box.append(p);
    return;
  }
  const table = document.createElement('table');
  logRows(log).forEach((row, i) => {
    const tr = table.insertRow();
    for (const value of row) {
      const cell = document.createElement(i ? 'td' : 'th');
      cell.textContent = value;
      tr.append(cell);
    }
  });
  box.append(table);
}

function copyLog(log: readonly Round[]): void {
  const say = (text: string) => () => void (el('copy').textContent = text);
  navigator.clipboard
    .writeText(logRows(log).map((row) => row.join('\t')).join('\n'))
    .then(say('Copied!'), say('Copy failed'));
}

// ----- Buttons -----

export function bindScreens(game: Game): void {
  const click = (id: string, run: () => void) => void (el(id).onclick = run);
  click('open', () => game.show('menu'));
  click('resume', () => game.show(null));
  click('sound', () => game.setMuted(!game.sound.muted));
  click('music', () => game.setMusicOn(!game.sound.musicOn));
  click('rounds', () => game.showFrom('log', 'menu'));
  click('board-open', () => game.showFrom('board', 'menu'));
  click('back', () => game.back());
  click('board-back', () => game.back());
  click('popout', () =>
    void window.open(`${location.href.split('#')[0]}#board`, 'nine-board', 'popup,width=1280,height=720'),
  );
  click('quit', () => {
    game.show(null);
    game.toIdle();
  });
  click('copy', () => copyLog(game.log));
  click('skip', () => {
    game.skipPractice();
    el('skip').blur();
  });
  click('next', () => game.next());
  nameField().oninput = () => game.rename(typedName());
  nameField().onkeydown = (e) => {
    if (e.key === 'Enter') game.next();
  };
  bindStaff(game);
  // A click beside the card closes the panel.
  for (const id of ['menu', 'log', 'board', 'staff'])
    el(id).addEventListener('pointerdown', (e) => {
      if (e.target === el(id)) game.show(null);
    });
  for (const type of ['pointermove', 'pointerdown', 'keydown']) addEventListener(type, () => game.touchPanel());
}
