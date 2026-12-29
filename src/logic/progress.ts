import { CREATURES } from '../data/creatures.ts';
import { MAPS, START } from '../data/maps.ts';
import type { SaveDefinition } from '../kit/save.ts';
import { MAX_LEVEL, newUid, statsAtLevel, type Creature, type CreatureData, type SpeciesDef } from './creatures.ts';
import { PARTY_MAX, type BookEntry, type GameState, type Position } from './gameState.ts';
import { parseMap, placeNpcs, type MapDef } from './map.ts';
import { LEVEL_CAP, xpToNextLevel } from './xp.ts';

/** What this game remembers between visits. */
export interface Progress {
  /** Null until a buddy has been picked. */
  game: GameState | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether something was saved that the mended version has no place for. */
const hasMore = (saved: Record<string, unknown>, mended: object): boolean =>
  Object.keys(saved).some((key) => !Object.hasOwn(mended, key));

/** The save, for these creatures and maps. */
export const defineProgress = (
  creatures: CreatureData,
  maps: Readonly<Record<string, MapDef>>,
): SaveDefinition<Progress> => ({
  version: 1,
  defaults: () => ({ game: null }),
  migrations: {},
  // An update may take away or move what a save speaks of. The game goes on with the rest.
  repair: (data) => {
    if (!isRecord(data)) throw new Error('not a save');
    if (data.game === null) return { data, lost: hasMore(data, { game: null }) };
    const { game, lost } = repairGame(data.game, creatures, maps);
    return { data: { game }, lost: lost || hasMore(data, { game }) };
  },
  // repair() has just built every part of it.
  validate: (data): data is Progress => isRecord(data) && (data.game === null || isRecord(data.game)),
});

export const progressSave = defineProgress(CREATURES, MAPS);

/**
 * Makes a saved game fit the creatures and maps there are now. `lost` says that
 * something had to go, which can also mean that a newer copy of the game made it.
 */
function repairGame(
  saved: unknown,
  creatures: CreatureData,
  maps: Readonly<Record<string, MapDef>>,
): { game: GameState; lost: boolean } {
  if (!isRecord(saved) || !Array.isArray(saved.party)) throw new Error('no party');

  const species = new Map(creatures.species.map((one) => [one.id, one]));
  const seenUids = new Set<string>();
  let lost = false;
  const keep = (list: unknown[]) =>
    list.flatMap((creature) => {
      const fixed = repairCreature(creature, species, seenUids);
      // A level or XP above what this version allows goes down to that.
      if (!fixed || hasMore(creature as Creature & Record<string, unknown>, fixed) || fixed.level !== (creature as Creature).level || fixed.xp < (creature as Creature).xp) lost = true;
      return fixed ? [fixed] : [];
    });
  const party = keep(saved.party);
  /** What is not a list has to go too, though having none at all is fine. */
  const listOf = (value: unknown): unknown[] => {
    if (value !== undefined && !Array.isArray(value)) lost = true;
    return Array.isArray(value) ? value : [];
  };
  const box = keep(listOf(saved.box));
  if (party.length === 0) party.push(...box.splice(0, 1));
  if (party.length > PARTY_MAX) box.unshift(...party.splice(PARTY_MAX));
  if (party.length === 0) throw new Error('no creatures left');

  const book: Record<string, BookEntry> = {};
  if (saved.book !== undefined && !isRecord(saved.book)) lost = true;
  for (const [id, entry] of Object.entries(isRecord(saved.book) ? saved.book : {})) {
    if (species.has(id) && (entry === 'seen' || entry === 'caught')) book[id] = entry;
    else lost = true;
  }
  for (const { speciesId } of [...party, ...box]) book[speciesId] = 'caught';

  const beaten = listOf(saved.npcsBeaten);
  const npcsBeaten = [...new Set(beaten.filter((id): id is string => typeof id === 'string' && id.length > 0))];
  if (beaten.some((id) => typeof id !== 'string')) lost = true;
  if (isRecord(saved.position)) {
    if (!Object.hasOwn(maps, String(saved.position.map)) || hasMore(saved.position, START)) lost = true;
  }
  const game = { party, box, book, position: repairPosition(saved.position, maps, npcsBeaten), npcsBeaten };
  return { game, lost: lost || hasMore(saved, game) };
}

/** A saved creature made to fit today's creatures.json, or null if it can't be. */
function repairCreature(saved: unknown, species: Map<string, SpeciesDef>, seenUids: Set<string>): Creature | null {
  if (!isRecord(saved)) return null;
  const kind = species.get(saved.speciesId as string);
  const whole = (value: unknown, otherwise: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : otherwise;
  if (!kind || typeof saved.level !== 'number' || !Number.isInteger(saved.level)) return null;
  if (saved.level < 1 || saved.level > MAX_LEVEL) return null;
  // Above this version's cap (e.g. the cap was lowered): keep the creature, at the cap.
  const level = Math.min(saved.level, LEVEL_CAP);
  const stats = statsAtLevel(kind.baseStats, level);
  const maxXp = level >= LEVEL_CAP ? 0 : xpToNextLevel(level) - 1;
  let uid = typeof saved.uid === 'string' && saved.uid.length > 0 ? saved.uid : newUid();
  if (seenUids.has(uid)) uid = newUid();
  seenUids.add(uid);
  return {
    uid,
    speciesId: kind.id,
    level,
    xp: Math.min(maxXp, Math.max(0, whole(saved.xp, 0))),
    hp: Math.min(stats.maxHp, Math.max(0, whole(saved.hp, stats.maxHp))),
    ...stats,
  };
}

/** Where the player carries on. Trainers who stepped aside (npcsBeaten) stand where the game will draw them. */
function repairPosition(
  saved: unknown,
  maps: Readonly<Record<string, MapDef>>,
  npcsBeaten: readonly string[],
): Position {
  if (isRecord(saved) && typeof saved.map === 'string' && Object.hasOwn(maps, saved.map)) {
    const { x, y } = saved;
    let map;
    try {
      map = parseMap(placeNpcs(maps[saved.map]!, npcsBeaten));
    } catch (error) {
      // A mistake in a map must not cost anyone their creatures.
      console.error(error);
      return { ...START };
    }
    // Nobody can stand on part of a tile. Never carry on standing on an exit, or
    // opening the game would send you straight to another area.
    if (typeof x === 'number' && typeof y === 'number' && map.isWalkable(x, y) && !map.warpAt(x, y)) {
      return { map: saved.map, x, y };
    }
  }
  return { ...START };
}
