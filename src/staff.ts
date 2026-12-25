/** Staff tools: take one round, or the whole day, off the leaderboard. Every step asks first, inside the page. */
import { ranking } from './core/ranking';
import type { Game } from './game';
import { el } from './screens';
import { isSaving } from './storage';

const clock = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** What happens after "Yes". */
let agreed: (() => void) | null = null;

/** The list, with nothing waiting for an answer. */
export function showStaff(game: Game): void {
  agreed = null;
  el('staff-ask').classList.remove('on');
  el('staff-list').classList.add('on');
  el('staff-warning').textContent = isSaving()
    ? ''
    : 'Scores cannot be saved on this computer right now. They are kept only until this page is closed.';
  const rows = ranking(game.log, Date.now());
  const list = el('staff-rows');
  list.textContent = '';
  for (const r of rows) {
    const li = document.createElement('li');
    for (const value of [r.name, r.score.toLocaleString('en-US'), clock(r.at)]) {
      const cell = document.createElement('span');
      cell.textContent = value;
      li.append(cell);
    }
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.onclick = () =>
      ask(`Remove ${r.name}, ${r.score.toLocaleString('en-US')} points at ${clock(r.at)}, from today's list?`, 'Yes, remove', () =>
        game.removeRound(r.at),
      );
    li.append(remove);
    list.append(li);
  }
  if (!rows.length) {
    const li = document.createElement('li');
    li.textContent = "Today's list is empty.";
    list.append(li);
  }
  el('staff-clear').style.display = rows.length ? '' : 'none';
}

function ask(question: string, yes: string, run: () => void): void {
  agreed = run;
  el('staff-question').textContent = question;
  el('staff-yes').textContent = yes;
  el('staff-list').classList.remove('on');
  el('staff-ask').classList.add('on');
  el('staff-no').focus();
}

export function bindStaff(game: Game): void {
  el('staff-open').onclick = () => game.showFrom('staff', 'menu');
  el('staff-back').onclick = () => game.back();
  el('staff-clear').onclick = () => {
    const n = ranking(game.log, Date.now()).length;
    ask(`Clear today's list? This takes ${n === 1 ? '1 score' : `all ${n} scores`} off the leaderboard.`, 'Yes, clear the list', () =>
      game.clearToday(),
    );
  };
  el('staff-yes').onclick = () => {
    agreed?.();
    showStaff(game);
    el('staff-back').focus();
  };
  el('staff-no').onclick = () => {
    showStaff(game);
    el('staff-back').focus();
  };
}
