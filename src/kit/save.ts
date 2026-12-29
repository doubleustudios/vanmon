import type { TextStorage } from './storage.ts';

/** What a game tells the kit about its save. */
export interface SaveDefinition<Data> {
  /** Goes up by one whenever the shape of the data changes. Starts at 1. */
  version: number;
  /** The progress of someone who has never played. */
  defaults: () => Data;
  /** Whether something read from the browser really is this game's data. */
  validate: (data: unknown) => data is Data;
  /** `migrations[1]` turns version 1 data into version 2 data, and so on. */
  migrations: Readonly<Record<number, (data: unknown) => unknown>>;
  /**
   * Mends data of the current version where it can, such as a place that is no
   * longer on the map. `lost` says that something had to be left out; a copy of
   * the save is kept then. Throws when nothing can be made of it.
   */
  repair?: (data: unknown) => { data: unknown; lost: boolean };
}

/**
 * new: nothing was saved. loaded: read as it was. upgraded: from an older
 * version. reset: it could not be read, so a copy was kept and the game starts
 * fresh. newer: a later version or build of the game made it and this one cannot
 * read all of it, so it is left alone, and nothing is kept until that one is back.
 */
export type SaveStatus = 'new' | 'loaded' | 'upgraded' | 'reset' | 'newer';

export interface Save<Data> {
  readonly data: Data;
  readonly status: SaveStatus;
  /** False when the browser is not keeping progress. Tell the player. It may come right later. */
  readonly kept: boolean;
  /** Changes the progress and saves it. */
  update(change: (data: Data) => Data): void;
  /** Takes in what another tab has saved since, for a moment when that matters. */
  refresh(): void;
  /**
   * Keeps a copy of the progress so far. Call it before replacing someone's whole
   * game. If there is no room for the copy, nothing is saved from then on.
   */
  keepCopy(): void;
}

/** How many copies of older saves to keep. Enough that a child who starts over again and again loses nothing. */
const MOST_COPIES = 20;

/** The copies kept in `<id>.save.backup`, newest last. */
export function readCopies(id: string, storage: TextStorage): string[] {
  const raw = storage.getItem(`${id}.save.backup`);
  if (raw === null) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (Array.isArray(list)) return list.filter((copy) => typeof copy === 'string');
  } catch {
    // A lone copy, from before there was a list.
  }
  return [raw];
}

/**
 * Opens `<id>.save`. Never throws because of what the browser holds.
 * `build` is when this copy of the game was made, and goes up with every build.
 * It tells a save that is damaged from one that a newer copy made.
 */
export function openSave<Data>(
  id: string,
  definition: SaveDefinition<Data>,
  storage: TextStorage | null,
  build = 0,
): Save<Data> {
  const key = `${id}.save`;
  let status: SaveStatus = 'new';
  let data = definition.defaults();
  /** Saving would destroy something that cannot be got back, so it is over for this visit. */
  let closed = storage === null;
  /** The last try to save went wrong, for example because the iPad is full. The next may go well. */
  let failing = false;
  /** What was in the browser when this tab last read it or saved. Anything else came from another tab. */
  let seen: string | null = null;

  const attempt = (act: (storage: TextStorage) => void): boolean => {
    if (!storage) return false;
    try {
      act(storage);
      return true;
    } catch {
      return false;
    }
  };
  const asText = () => JSON.stringify({ version: definition.version, build, data });
  const write = () => {
    if (closed) return;
    const raw = asText();
    failing = !attempt((to) => to.setItem(key, raw));
    if (!failing) seen = raw;
  };
  const read = (): string | null => {
    let raw: string | null = null;
    if (!attempt((from) => (raw = from.getItem(key)))) closed = true;
    return raw;
  };
  const copy = (raw: string): boolean =>
    attempt((to) => {
      const others = readCopies(id, to).filter((other) => other !== raw);
      to.setItem(`${key}.backup`, JSON.stringify([...others, raw].slice(-MOST_COPIES)));
    });

  /** Takes in what is saved now, which may have come from another tab. */
  const refresh = () => {
    const latest = closed ? null : read();
    // When there is no room to save, what is here is ahead of what is there.
    if (latest === null || latest === seen) return;
    seen = latest;
    // What could not be saved here is about to make way.
    if (failing) copy(asText());
    const result = readSave(latest, definition);
    // It could be read when this tab opened, so a later version of the game made
    // it. Leave it alone: that version still can.
    if (typeof result === 'string' || result.lost) closed = true;
    else data = result.data;
  };

  const raw = read();
  seen = raw;
  if (raw !== null) {
    const result = readSave(raw, definition);
    const whole = typeof result === 'object' && !result.lost;
    if (typeof result === 'object') data = result.data;
    if (result === 'newer' || (!whole && buildOf(raw) > build)) status = 'newer';
    else if (result === 'damaged') status = 'reset';
    else status = result.upgraded ? 'upgraded' : 'loaded';
    // Without a copy, saving now would destroy the only one there is.
    if (!whole && !copy(raw)) closed = true;
    // An old copy of the game can open once more after a new one has saved, for
    // example with no network. It must not write over that progress.
    if (status === 'newer') closed = true;
    if (status === 'upgraded') write();
  }
  // Finds out now whether there is any room, so the player can be told at once.
  if (!closed && !failing) {
    failing = !attempt((to) => {
      to.setItem(`${id}.check`, '1');
      to.removeItem(`${id}.check`);
    });
  }

  return {
    get data() {
      return data;
    },
    status,
    get kept() {
      return !closed && !failing;
    },
    update(change) {
      refresh();
      data = change(data);
      write();
    },
    refresh,
    keepCopy() {
      if (closed) return;
      // When saving fails, the newest progress is only here.
      const latest = failing ? asText() : read();
      if (latest !== null && !copy(latest)) closed = true;
    },
  };
}

/** Which build of the game made a save. 0 when it does not say. */
function buildOf(raw: string): number {
  try {
    const { build } = JSON.parse(raw) as { build?: unknown };
    return typeof build === 'number' ? build : 0;
  } catch {
    return 0;
  }
}

function readSave<Data>(
  raw: string,
  definition: SaveDefinition<Data>,
): { data: Data; upgraded: boolean; lost: boolean } | 'newer' | 'damaged' {
  try {
    const file: unknown = JSON.parse(raw);
    if (typeof file !== 'object' || file === null || !('version' in file) || !('data' in file)) return 'damaged';
    const { version } = file;
    if (typeof version !== 'number' || !Number.isInteger(version)) return 'damaged';
    if (version > definition.version) return 'newer';
    if (version < 1) return 'damaged';
    let data: unknown = file.data;
    for (let from = version; from < definition.version; from += 1) {
      const migrate = definition.migrations[from];
      if (!migrate) return 'damaged';
      data = migrate(data);
    }
    let lost = false;
    if (definition.repair) ({ data, lost } = definition.repair(data));
    return definition.validate(data) ? { data, upgraded: version < definition.version, lost } : 'damaged';
  } catch {
    return 'damaged';
  }
}
