import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openSave, readCopies, type SaveDefinition } from './save.ts';
import { openSettings } from './settings.ts';
import { askToKeep, browserStorage, type TextStorage } from './storage.ts';

interface Data {
  level: number;
  coins: number;
}

const definition: SaveDefinition<Data> = {
  version: 3,
  defaults: () => ({ level: 1, coins: 0 }),
  validate: (data): data is Data =>
    typeof data === 'object' &&
    data !== null &&
    typeof (data as Data).level === 'number' &&
    typeof (data as Data).coins === 'number',
  migrations: {
    1: (data) => ({ stage: (data as { stage: number }).stage, gold: 0 }),
    2: (data) => ({ level: (data as { stage: number }).stage, coins: (data as { gold: number }).gold }),
  },
};

const stored = (key = 'my-game.save') => JSON.parse(localStorage.getItem(key)!);
const put = (value: unknown) =>
  localStorage.setItem('my-game.save', typeof value === 'string' ? value : JSON.stringify(value));

beforeEach(() => localStorage.clear());

describe('openSave', () => {
  it('starts fresh, and remembers for the next visit', () => {
    const first = openSave('my-game', definition, localStorage);
    expect(first.status).toBe('new');
    first.update((data) => ({ ...data, coins: 5 }));
    expect(stored()).toEqual({ version: 3, build: 0, data: { level: 1, coins: 5 } });

    const second = openSave('my-game', definition, localStorage);
    expect(second.status).toBe('loaded');
    expect(second.data).toEqual({ level: 1, coins: 5 });
  });

  it('upgrades step by step from any older version, and saves the result', () => {
    put({ version: 1, data: { stage: 4 } });
    const fromOne = openSave('my-game', definition, localStorage);
    expect(fromOne.status).toBe('upgraded');
    expect(fromOne.data).toEqual({ level: 4, coins: 0 });
    expect(stored()).toEqual({ version: 3, build: 0, data: { level: 4, coins: 0 } });

    put({ version: 2, data: { stage: 6, gold: 9 } });
    expect(openSave('my-game', definition, localStorage).data).toEqual({ level: 6, coins: 9 });
  });

  it.each([
    ['cut-off text', '{"version":3,"data":{"lev'],
    ['something else entirely', '"hello"'],
    ['null', 'null'],
    ['data of the wrong shape', '{"version":3,"data":{"level":"two"}}'],
    ['a version that never was', '{"version":0,"data":{"level":2,"coins":1}}'],
    ['old data its migration cannot read', '{"version":1,"data":null}'],
    ['nothing at all', ''],
  ])('keeps a copy of %s and starts fresh', (_name, raw) => {
    put(raw);
    const save = openSave('my-game', definition, localStorage);
    expect(save.status).toBe('reset');
    expect(save.data).toEqual({ level: 1, coins: 0 });
    expect(readCopies('my-game', localStorage)).toEqual([raw]);
    expect(save.kept).toBe(true);
  });

  it('leaves the save of a newer version of the game alone', () => {
    const newer = '{"version":4,"data":{"level":9,"coins":1}}';
    put(newer);
    const save = openSave('my-game', definition, localStorage);
    expect(save.status).toBe('newer');
    expect(save.data).toEqual({ level: 1, coins: 0 });
    expect(save.kept).toBe(false);
    save.update((data) => ({ ...data, coins: 3 }));
    expect(localStorage.getItem('my-game.save')).toBe(newer);
    expect(readCopies('my-game', localStorage)).toEqual([newer]);
  });

  it('does not undo what another tab has saved since', () => {
    const one = openSave('my-game', definition, localStorage);
    const two = openSave('my-game', definition, localStorage);
    two.update((data) => ({ ...data, level: 8 }));
    one.update((data) => ({ ...data, coins: data.coins + 1 }));
    expect(stored().data).toEqual({ level: 8, coins: 1 });

    put({ version: 4, data: { level: 9 } });
    one.update((data) => ({ ...data, coins: 7 }));
    expect(stored()).toEqual({ version: 4, data: { level: 9 } });
    expect(one.kept).toBe(false);
  });

  it('keeps two games apart, even when one name begins with the other', () => {
    openSave('snow', definition, localStorage).update((data) => ({ ...data, coins: 1 }));
    openSave('snow-day', definition, localStorage).update((data) => ({ ...data, coins: 2 }));
    expect(openSave('snow', definition, localStorage).data.coins).toBe(1);
    expect(openSave('snow-day', definition, localStorage).data.coins).toBe(2);
  });

  it('plays on without storage, and says that progress is not kept', () => {
    const save = openSave('my-game', definition, null);
    expect(save.kept).toBe(false);
    save.update((data) => ({ ...data, coins: 3 }));
    expect(save.data.coins).toBe(3);
  });

  /** localStorage with no room left. `room` can be changed during a test. */
  const fullStorage = () => {
    const full = {
      room: false,
      getItem: (key: string) => localStorage.getItem(key),
      setItem(key: string, value: string) {
        if (!full.room) throw new DOMException('full', 'QuotaExceededError');
        localStorage.setItem(key, value);
      },
      removeItem: (key: string) => localStorage.removeItem(key),
    };
    return full;
  };

  it('still reads a save when there is no room, goes on with it, and saves again once there is', () => {
    openSave('my-game', definition, localStorage).update(() => ({ level: 7, coins: 1 }));
    const full = fullStorage();
    const save = openSave('my-game', definition, full);
    expect(save).toMatchObject({ status: 'loaded', data: { level: 7, coins: 1 }, kept: false });
    save.update((data) => ({ ...data, coins: 2 }));
    save.update((data) => ({ ...data, level: data.level + 1 }));
    expect(save.data).toEqual({ level: 8, coins: 2 });
    expect(stored().data).toEqual({ level: 7, coins: 1 });

    full.room = true;
    save.update((data) => ({ ...data, coins: data.coins + 1 }));
    expect(save.kept).toBe(true);
    expect(stored().data).toEqual({ level: 8, coins: 3 });
  });

  it('does not replace a game when there is no room for a copy of it', () => {
    openSave('my-game', definition, localStorage).update(() => ({ level: 7, coins: 1 }));
    const full = fullStorage();
    full.room = true;
    const save = openSave('my-game', definition, full);
    full.room = false;
    save.keepCopy();
    full.room = true; // The new game is smaller, so it would have fitted.
    save.update(definition.defaults);
    expect(save.kept).toBe(false);
    expect(save.data).toEqual({ level: 1, coins: 0 });
    expect(stored().data).toEqual({ level: 7, coins: 1 });
  });

  it.each([
    ['cannot read', '{"version":3,"data":{"level":"ninety"}}'],
    ['can only read in part', '{"version":3,"data":{"level":90,"coins":-1}}'],
  ])('leaves alone what another tab saved since and this one %s', (_name, raw) => {
    const mending: SaveDefinition<Data> = {
      ...definition,
      repair: (data) => ({ data: { ...(data as Data), coins: 0 }, lost: (data as Data).coins < 0 }),
    };
    const save = openSave('my-game', mending, localStorage);
    save.update((data) => ({ ...data, coins: 4 }));
    put(raw);
    save.update((data) => ({ ...data, level: 2 }));
    expect(localStorage.getItem('my-game.save')).toBe(raw);
    expect(save.kept).toBe(false);
  });

  describe('and a save that a newer build of the game made', () => {
    const strict: SaveDefinition<Data> = {
      ...definition,
      // This build knows nothing above level 20.
      repair: (data) => {
        const { level, coins } = data as Data;
        if (level > 90) throw new Error('nothing to be made of it');
        return { data: { level: Math.min(20, level), coins }, lost: level > 20 };
      },
    };
    const openStrict = (build: number) => openSave('my-game', strict, localStorage, build);
    const save = (level: number, build: number) =>
      openSave('my-game', definition, localStorage, build).update(() => ({ level, coins: 1 }));

    it('leaves it alone when it can only read a part, and goes on with that', () => {
      save(60, 200);
      const old = openStrict(100);
      expect(old).toMatchObject({ status: 'newer', kept: false, data: { level: 20, coins: 1 } });
      old.update((data) => ({ ...data, coins: 2 }));
      expect(old.data.coins).toBe(2);
      expect(stored()).toEqual({ version: 3, build: 200, data: { level: 60, coins: 1 } });
    });

    it('leaves it alone when it can make nothing of it', () => {
      save(95, 200);
      const old = openStrict(100);
      expect(old).toMatchObject({ status: 'newer', kept: false });
      old.update((data) => data);
      expect(stored().data.level).toBe(95);
    });

    it('goes on as always when it can read everything', () => {
      save(15, 200);
      const old = openStrict(100);
      expect(old).toMatchObject({ status: 'loaded', kept: true });
      old.update((data) => ({ ...data, coins: 2 }));
      expect(stored()).toEqual({ version: 3, build: 100, data: { level: 15, coins: 2 } });
    });

    it('mends one from the same build or an older one', () => {
      save(60, 100);
      expect(openStrict(100)).toMatchObject({ status: 'loaded', kept: true });
      expect(readCopies('my-game', localStorage)).toHaveLength(1);
    });
  });

  it('goes on from the newest progress when the room runs out part of the way through', () => {
    const full = fullStorage();
    full.room = true;
    const save = openSave('my-game', definition, full);
    save.update((data) => ({ ...data, coins: 1 }));
    full.room = false;
    save.update((data) => ({ ...data, coins: data.coins + 1 }));
    save.update((data) => ({ ...data, coins: data.coins + 1 }));
    expect(save.data.coins).toBe(3);
    expect(save.kept).toBe(false);

    // Someone starts over once there is room: the copy has everything.
    full.room = true;
    save.keepCopy();
    expect(JSON.parse(readCopies('my-game', localStorage).at(-1)!).data.coins).toBe(3);
  });

  it('keeps a copy of progress it could not save when another tab saves something else', () => {
    const full = fullStorage();
    const save = openSave('my-game', definition, full);
    save.update((data) => ({ ...data, coins: 9 }));
    full.room = true;
    openSave('my-game', definition, localStorage).update(() => ({ level: 5, coins: 5 }));
    save.refresh();
    expect(save.data).toEqual({ level: 5, coins: 5 });
    expect(JSON.parse(readCopies('my-game', localStorage)[0]!).data.coins).toBe(9);
  });

  it('goes on from what another tab saved, also when the room has run out since', () => {
    const full = fullStorage();
    full.room = true;
    const save = openSave('my-game', definition, full);
    full.room = false;
    openSave('my-game', definition, localStorage).update(() => ({ level: 5, coins: 5 }));
    save.update((data) => ({ ...data, coins: data.coins + 1 }));
    save.update((data) => ({ ...data, coins: data.coins + 1 }));
    expect(save.data).toEqual({ level: 5, coins: 7 });
  });

  it('takes in what another tab saved when asked', () => {
    const save = openSave('my-game', definition, localStorage);
    openSave('my-game', definition, localStorage).update(() => ({ level: 5, coins: 5 }));
    expect(save.data.level).toBe(1);
    save.refresh();
    expect(save.data).toEqual({ level: 5, coins: 5 });
  });

  it('writes nothing over a damaged save until there is something to save', () => {
    put('damaged');
    const save = openSave('my-game', definition, localStorage);
    expect(localStorage.getItem('my-game.save')).toBe('damaged');
    save.update((data) => ({ ...data, coins: 1 }));
    expect(stored().data).toEqual({ level: 1, coins: 1 });
  });

  it('notices when storage stops working part of the way through', () => {
    const full: TextStorage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    const save = openSave('my-game', definition, full);
    save.update((data) => ({ ...data, coins: 3 }));
    expect(save.data.coins).toBe(3);
    expect(save.kept).toBe(false);
  });

  it('mends what it can, and keeps a copy only when something is lost', () => {
    const mending: SaveDefinition<Data> = {
      ...definition,
      repair: (data) => {
        const { level, coins } = data as Data;
        if (level === 13) throw new Error('nothing to be done');
        return { data: { level: Math.min(level, 9), coins: Math.max(coins, 0) }, lost: coins < 0 };
      },
    };
    put({ version: 3, data: { level: 12, coins: 4 } });
    const mended = openSave('my-game', mending, localStorage);
    expect(mended).toMatchObject({ status: 'loaded', data: { level: 9, coins: 4 } });
    expect(readCopies('my-game', localStorage)).toEqual([]);

    const losing = '{"version":3,"data":{"level":2,"coins":-1}}';
    put(losing);
    expect(openSave('my-game', mending, localStorage).data).toEqual({ level: 2, coins: 0 });
    expect(readCopies('my-game', localStorage)).toEqual([losing]);

    put({ version: 3, data: { level: 13, coins: 1 } });
    expect(openSave('my-game', mending, localStorage).status).toBe('reset');
  });

  it('keeps the last twenty copies, each only once, and an older lone copy', () => {
    localStorage.setItem('my-game.save.backup', '{"version":1,"da');
    const save = openSave('my-game', definition, localStorage);
    save.keepCopy(); // nothing saved yet
    const copies = () => readCopies('my-game', localStorage);
    expect(copies()).toEqual(['{"version":1,"da']);
    const coins = () => copies().map((copy) => (copy.startsWith('{"version":3') ? JSON.parse(copy).data.coins : copy));
    for (let i = 1; i <= 19; i += 1) {
      save.update((data) => ({ ...data, coins: i }));
      save.keepCopy();
      save.keepCopy();
    }
    expect(coins()).toEqual(['{"version":1,"da', ...Array.from({ length: 19 }, (_, i) => i + 1)]);
    save.update((data) => ({ ...data, coins: 20 }));
    save.keepCopy();
    expect(coins()).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('never writes over a damaged save it could not copy', () => {
    const setItem = vi.fn((key: string) => {
      if (key.endsWith('.backup')) throw new Error('full');
    });
    const save = openSave('my-game', definition, { getItem: () => 'damaged', setItem, removeItem: () => undefined });
    save.update((data) => ({ ...data, coins: 3 }));
    expect(setItem.mock.calls.map(([key]) => key)).toEqual(['my-game.save.backup']);
    expect(save.kept).toBe(false);
  });
});

describe('browserStorage', () => {
  it('is what the browser has', () => {
    expect(browserStorage()).toBe(window.localStorage);
  });

  it('is null when the browser refuses', () => {
    const refuse = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(browserStorage()).toBeNull();
    refuse.mockRestore();
  });
});

describe('openSettings', () => {
  it('remembers the mute button, and shrugs off damage', () => {
    openSettings('my-game', localStorage).setMuted(true);
    expect(stored('my-game.settings')).toEqual({ muted: true });
    expect(openSettings('my-game', localStorage).muted).toBe(true);
    localStorage.setItem('my-game.settings', '{{{');
    expect(openSettings('my-game', localStorage).muted).toBe(false);
    expect(openSettings('my-game', null).muted).toBe(false);
  });
});

describe('askToKeep', () => {
  it('asks the browser, and shrugs when it cannot', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    expect(await askToKeep({ storage: { persist } })).toBe(true);
    expect(persist).toHaveBeenCalledOnce();
    expect(await askToKeep({})).toBe(false);
    expect(await askToKeep({ storage: { persist: () => Promise.reject(new Error('no')) } })).toBe(false);
  });
});
