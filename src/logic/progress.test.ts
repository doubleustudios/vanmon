import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CREATURES } from '../data/creatures.ts';
import { MAPS, START } from '../data/maps.ts';
import { openSave, readCopies } from '../kit/save.ts';
import { createCreature, statsAtLevel, type Creature, type CreatureData } from './creatures.ts';
import { newGame, PARTY_MAX, type GameState } from './gameState.ts';
import { parseMap } from './map.ts';
import { defineProgress, progressSave } from './progress.ts';
import { LEVEL_CAP, xpToNextLevel } from './xp.ts';

const base = { hp: 50, attack: 50, defense: 50 };
const data: CreatureData = {
  moves: [{ id: 'bump', name: 'Bump', type: 'normal', power: 35 }],
  species: [
    { id: 'firey', name: 'Firey', type: 'fire', image: 'f.svg', baseStats: base, moves: ['bump'] },
    { id: 'watery', name: 'Watery', type: 'water', image: 'w.svg', baseStats: base, moves: ['bump'] },
  ],
};
const creature = (id: string, level = 5): Creature => createCreature(data.species.find((one) => one.id === id)!, level);

const KEY = 'vanmon.save';
const open = (creatures = data, maps = MAPS) => openSave('vanmon', defineProgress(creatures, maps), localStorage);
const copies = () => readCopies('vanmon', localStorage);

function game(): GameState {
  const start = newGame(creature('firey'));
  return {
    ...start,
    party: [...start.party, { ...creature('watery', 3), hp: 4, xp: 7 }],
    box: [creature('watery', 2)],
    book: { firey: 'caught', watery: 'caught' },
    position: { map: 'route', x: 5, y: 5 },
  };
}

/** Saves a game, then lets `edit` tamper with what was stored. */
function stored(edit: (saved: any) => void, state = game()): string {
  open().update(() => ({ game: state }));
  const file = JSON.parse(localStorage.getItem(KEY)!);
  edit(file.data.game);
  const raw = JSON.stringify(file);
  localStorage.setItem(KEY, raw);
  return raw;
}
/** What is left of a game after `edit`. */
const after = (edit: (saved: any) => void, maps = MAPS) => {
  stored(edit);
  return open(data, maps).data.game!;
};

beforeEach(() => localStorage.clear());

describe('saving', () => {
  it('has no game until a buddy is picked, then carries on exactly where it was', () => {
    expect(open().data).toEqual({ game: null });
    const state = game();
    open().update(() => ({ game: state }));
    const later = open();
    expect(later.status).toBe('loaded');
    expect(later.data.game).toEqual(state);
    expect(copies()).toEqual([]);
  });

  it('works with the real creatures and maps', () => {
    const buddy = createCreature(CREATURES.species[0]!, 5);
    openSave('vanmon', progressSave, localStorage).update(() => ({ game: newGame(buddy) }));
    expect(openSave('vanmon', progressSave, localStorage).data.game!.party).toEqual([buddy]);
  });

  it.each([
    ['no game at all', '{"version":1,"data":{}}'],
    ['data that is a word', '{"version":1,"data":"save"}'],
    ['a party that is not a list', '{"version":1,"data":{"game":{"party":"x"}}}'],
    ['nobody in the party or the Box', '{"version":1,"data":{"game":{"party":[],"box":[]}}}'],
    ['the old VanMon’s save, which it will learn to read later', '{"version":2,"savedAt":"","state":{"party":[]}}'],
  ])('starts fresh from %s, and keeps a copy', (_name, raw) => {
    localStorage.setItem(KEY, raw);
    expect(open().data).toEqual({ game: null });
    expect(copies()).toEqual([raw]);
  });
});

describe('repairs that keep the game going', () => {
  it('leaves out creatures that are no longer in the game, and keeps a copy of the save', () => {
    const raw = stored((saved) => (saved.party[1].speciesId = 'deleted-mon'));
    expect(open().data.game!.party).toHaveLength(1);
    expect(copies()).toEqual([raw]);
  });

  it('moves a Box creature into an emptied party', () => {
    const { party, box } = after((saved) => (saved.party = [{ ...saved.party[0], speciesId: 'gone' }]));
    expect(party.map((one) => one.speciesId)).toEqual(['watery']);
    expect(box).toEqual([]);
  });

  it('works out stats again when a parent has changed creatures.json', () => {
    const state = game();
    open().update(() => ({ game: state }));
    const stats = { hp: 80, attack: 90, defense: 30 };
    const changed = { ...data, species: data.species.map((one) => (one.id === 'firey' ? { ...one, baseStats: stats } : one)) };
    const [first] = open(changed).data.game!.party;
    expect(first).toMatchObject(statsAtLevel(stats, first!.level));
    expect(first!.maxHp).toBeGreaterThan(state.party[0]!.maxHp);
    expect(first!.hp).toBe(state.party[0]!.hp);
    expect(copies()).toEqual([]);
  });

  it('brings impossible stats, HP and XP back to what is allowed', () => {
    const { party, box } = after((saved) => {
      Object.assign(saved.party[0], { attack: 999, maxHp: 999, hp: 999, xp: 10_000 });
      Object.assign(saved.party[1], { hp: -3, xp: -4 });
      Object.assign(saved.box[0], { hp: 'lots', xp: 3.6 });
    });
    expect(party[0]).toMatchObject(statsAtLevel(base, 5));
    expect(party[0]!.hp).toBe(party[0]!.maxHp);
    expect(party[0]!.xp).toBe(xpToNextLevel(5) - 1);
    expect(party[1]).toMatchObject({ hp: 0, xp: 0 });
    expect(box[0]).toMatchObject({ hp: box[0]!.maxHp, xp: 4 });
  });

  it('keeps a creature above the level cap, at the cap and with no XP', () => {
    expect(after((saved) => Object.assign(saved.party[1], { level: LEVEL_CAP + 5, xp: 30 })).party[1]).toMatchObject({
      level: LEVEL_CAP,
      xp: 0,
    });
  });

  it.each([0, 2.5, 101, 'five'])('leaves out a creature of level %s', (level) => {
    expect(after((saved) => (saved.party[1].level = level)).party).toHaveLength(1);
  });

  it('moves creatures over the party’s limit into the Box, in front', () => {
    const big = { ...game(), party: Array.from({ length: PARTY_MAX + 2 }, () => creature('firey')) };
    stored(() => undefined, big);
    const { party, box } = open().data.game!;
    const uids = (list: Creature[]) => list.map((one) => one.uid);
    expect(uids(party)).toEqual(uids(big.party.slice(0, PARTY_MAX)));
    expect(uids(box)).toEqual(uids([...big.party.slice(PARTY_MAX), ...big.box]));
  });

  it('treats a missing Box as empty', () => {
    const { party, box } = after((saved) => delete saved.box);
    expect(party).toHaveLength(2);
    expect(box).toEqual([]);
  });

  it.each(['box', 'npcsBeaten'])('keeps a copy when %s is not a list', (part) => {
    const raw = stored((saved) => (saved[part] = { 0: 'something' }));
    expect(open().data.game).toMatchObject({ [part]: [] });
    expect(copies()).toEqual([raw]);
  });

  it('gives creatures with missing or repeated ids fresh ones', () => {
    const { party, box } = after((saved) => {
      saved.party[1].uid = saved.party[0].uid;
      delete saved.box[0].uid;
    });
    const uids = [...party, ...box].map((one) => one.uid);
    expect(new Set(uids).size).toBe(3);
    for (const uid of uids) expect(uid).toMatch(/./);
  });

  it('keeps only real Book entries, and every creature you own counts as caught', () => {
    const { book } = after((saved) => (saved.book = { firey: 'seen', ghost: 'caught', watery: 'banana' }));
    expect(book).toEqual({ firey: 'caught', watery: 'caught' });
  });

  it.each([
    [['gold-kid', 3, null, '', 'gold-kid'], ['gold-kid']],
    ['gold-kid', []],
    [undefined, []],
  ])('keeps only real names of beaten trainers: %j', (saved, kept) => {
    expect(after((state) => (state.npcsBeaten = saved)).npcsBeaten).toEqual(kept);
  });
});

it.each<[string, (saved: any) => void]>([
  ['a level above the cap', (saved) => (saved.party[0].level = LEVEL_CAP + 1)],
  ['a creature nobody has drawn yet', (saved) => (saved.book.robo = 'seen')],
  ['a Book that is not one', (saved) => (saved.book = ['firey'])],
  ['a trainer’s name that is not text', (saved) => (saved.npcsBeaten = [7])],
  ['a place that is not on the map', (saved) => (saved.position.map = 'moon')],
  ['more XP than a level can have here', (saved) => (saved.party[0].xp = 9999)],
  ['something new about a place', (saved) => (saved.position.floor = 2)],
  ['something new about the game', (saved) => (saved.badges = 1)],
  ['something new about a creature', (saved) => (saved.box[0].hat = 'red')],
])('keeps a copy of a save with %s', (_what, edit) => {
  const raw = stored(edit);
  expect(open().data.game!.party).toHaveLength(2);
  expect(copies()).toEqual([raw]);
});

it.each([null, game()])('keeps a copy of a save with something new beside the game', (state) => {
  const raw = JSON.stringify({ version: 1, data: { game: state, settings: {} } });
  localStorage.setItem(KEY, raw);
  expect(open().data.game).toEqual(state);
  expect(copies()).toEqual([raw]);
});

describe('where the player carries on', () => {
  const at = (position: unknown, npcsBeaten: string[] = [], maps = MAPS) =>
    after((saved) => Object.assign(saved, { position, npcsBeaten }), maps).position;

  it.each([
    ['a map that is gone', { map: 'moon', x: 1, y: 1 }],
    ['a tree', { map: 'town', x: 0, y: 0 }],
    ['half a tile', { map: 'town', x: 7.5, y: 5 }],
    ['an exit', { map: 'town', x: 9, y: 0 }],
    ['a trainer', { map: 'town', ...MAPS.town!.npcs![0]! }],
    ['the inside of a building', { map: 'valley', x: 17, y: 11 }],
    ['nowhere', null],
    ['a name every object has', { map: 'constructor', x: 1, y: 1 }],
  ])('is the start instead of %s', (_name, position) => {
    expect(at(position)).toEqual(START);
  });

  it('takes trainers who have stepped aside into account', () => {
    const kid = MAPS.gym!.npcs!.find(({ id }) => id === 'splash-kid')!;
    const [spot, aside] = [{ map: 'gym', x: kid.x, y: kid.y }, { map: 'gym', ...kid.beatenAt! }];
    expect(at(spot)).toEqual(START);
    expect(at(aside)).toEqual(aside);
    expect(at(spot, ['splash-kid'])).toEqual(spot);
    expect(at(aside, ['splash-kid'])).toEqual(START);
  });

  it('is the start when an update broke the map, with every creature still there', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const maps = { ...MAPS, route: { ...MAPS.route!, rows: [] } };
    expect(() => parseMap(maps.route)).toThrow();
    const state = after(() => undefined, maps);
    expect(state.position).toEqual(START);
    expect(state.party).toHaveLength(2);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
