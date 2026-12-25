/** One finished round, as stored on this computer. */
export interface Round {
  player: number;
  name: string;
  exact: number;
  loops: number;
  best: number;
  score: number;
  /** Median seconds between being able to draw and closing a loop, not counting drawing time. */
  wait: number;
  /** Rounds from early playtests lack the two fields below. */
  skipped?: boolean;
  at?: number;
  /** Taken off the leaderboard by staff. */
  hidden?: boolean;
}

const LOG = 'nine-log-v3';
/** A log that could not be read is put aside here, so nothing is lost for good. */
const BROKEN = 'nine-log-broken';
const MUTED = 'nine-muted';
const MUSIC = 'nine-music';

// Storage can be blocked, full or damaged. The game goes on without it.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** The whole log while storage refuses it. The next save that works stores it. */
let unsaved: readonly Round[] | null = null;
/** False while scores only live until this page is closed. */
export const isSaving = (): boolean => !unsaved;

const NUMBERS = ['player', 'exact', 'loops', 'best', 'score', 'wait'] as const;
function isRound(r: unknown): r is Round {
  if (typeof r !== 'object' || r === null) return false;
  const { name, at } = r as Partial<Round>;
  return (
    NUMBERS.every((key) => Number.isFinite((r as Partial<Round>)[key])) &&
    (name === undefined || typeof name === 'string') &&
    (at === undefined || Number.isFinite(at))
  );
}

function parse(text: string | null): Round[] {
  if (!text) return [];
  let list: unknown;
  try {
    list = JSON.parse(text);
  } catch {
    list = null;
  }
  const good = Array.isArray(list) ? list.filter(isRound) : [];
  if (!Array.isArray(list) || good.length < list.length) {
    if (read(BROKEN) !== text) write(BROKEN, text);
  }
  return good;
}

/** Always read again before writing, so two open windows never erase each other's scores. */
export function loadLog(): Round[] {
  const stored = parse(read(LOG));
  if (!unsaved) return stored;
  const known = new Set(unsaved.map((r) => r.at));
  return [...unsaved, ...stored.filter((r) => !known.has(r.at))];
}
export function saveLog(log: readonly Round[]): void {
  unsaved = write(LOG, JSON.stringify(log)) ? null : [...log];
}

export const loadMuted = (): boolean => !!read(MUTED);
export const saveMuted = (muted: boolean): void => void write(MUTED, muted ? '1' : '');

export const loadMusicOn = (): boolean => read(MUSIC) !== 'off';
export const saveMusicOn = (on: boolean): void => void write(MUSIC, on ? '' : 'off');
