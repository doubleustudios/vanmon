import { describe, expect, it } from 'vitest';
import { MAPS, START } from '../data/maps.ts';
import { parseMap, type Point } from './map.ts';
import {
  arrivalAt,
  isStanding,
  peekSpot,
  placeOf,
  startWalk,
  STEP_MS,
  stepWalk,
  tapTarget,
  turnTowards,
  type Walk,
  walkTo,
} from './walk.ts';

const town = parseMap(MAPS.town!);
const field = parseMap({ id: 'field', name: 'Field', rows: ['....', '.T..', '....'], warps: [] });

/** Walks until standing still, a frame at a time, and lists every tile stood on. */
function walkOut(walk: Walk, frameMs = 16): { walk: Walk; tiles: Point[] } {
  const tiles: Point[] = [];
  let now = walk;
  for (let frame = 0; now.next || now.path.length > 0; frame += 1) {
    if (frame > 10_000) throw new Error('never arrives');
    const step = stepWalk(now, frameMs);
    tiles.push(...step.arrived);
    now = step.walk;
  }
  return { walk: now, tiles };
}

describe('walking', () => {
  it('goes to the tapped tile, one tile at a time, and stays there', () => {
    const { walk, tiles } = walkOut(walkTo(startWalk({ x: 0, y: 0 }), field, { x: 2, y: 0 }));
    expect(tiles).toEqual([{ x: 1, y: 0 }, { x: 2, y: 0 }]);
    expect(walk.at).toEqual({ x: 2, y: 0 });
    expect(stepWalk(walk, 500)).toEqual({ walk, arrived: [] });
  });

  it('takes the same time whatever the frame rate', () => {
    const start = walkTo(startWalk({ x: 0, y: 0 }), field, { x: 3, y: 0 });
    const after = (frames: number, frameMs: number) => {
      let walk = start;
      for (let frame = 0; frame < frames; frame += 1) walk = stepWalk(walk, frameMs).walk;
      return placeOf(walk);
    };
    const smooth = after(50, 8);
    const slow = after(4, 100);
    expect(smooth.x).toBeCloseTo(400 / STEP_MS);
    expect(slow.x).toBeCloseTo(400 / STEP_MS);
  });

  it('is part of the way between two tiles during a step, highest in the middle', () => {
    const walk = stepWalk(walkTo(startWalk({ x: 0, y: 0 }), field, { x: 1, y: 0 }), STEP_MS / 2).walk;
    expect(placeOf(walk)).toEqual({ x: expect.closeTo(0.5), y: 0, lift: expect.closeTo(1) });
    expect(placeOf(startWalk({ x: 2, y: 1 }))).toEqual({ x: 2, y: 1, lift: 0 });
  });

  it('finishes the step it is on before following a new tap', () => {
    const going = stepWalk(walkTo(startWalk({ x: 0, y: 0 }), field, { x: 3, y: 0 }), STEP_MS / 2).walk;
    const { tiles } = walkOut(walkTo(going, field, { x: 0, y: 1 }));
    expect(tiles[0]).toEqual({ x: 1, y: 0 });
    expect(tiles.at(-1)).toEqual({ x: 0, y: 1 });
  });

  it('looks the way it is going, and keeps looking there when it stops', () => {
    const start = startWalk({ x: 0, y: 0 });
    expect(start.facing).toEqual({ x: 0, y: 1 }); // towards you
    const { walk } = walkOut(walkTo(start, field, { x: 2, y: 0 }));
    expect(walk.facing).toEqual({ x: 1, y: 0 });
  });

  it('knows where a tap will lead', () => {
    const beside = walkTo(startWalk({ x: 0, y: 0 }), field, { x: 1, y: 1 }); // a tree
    expect(beside.path.at(-1)).toEqual({ x: 1, y: 0 });
  });
});

it('is standing only when there is nowhere left to go', () => {
  const town = parseMap(MAPS.town!);
  const set = walkTo(startWalk(START), town, { x: START.x + 1, y: START.y });
  expect([startWalk(START), set, stepWalk(set, STEP_MS / 2).walk, stepWalk(set, STEP_MS).walk].map(isStanding)).toEqual([true, false, false, true]);
});

describe('tapTarget', () => {
  const pond = parseMap(MAPS.pond!);
  const exit = { x: 0, y: 8 };
  const tree = { x: 0, y: 9 };
  const open = { x: 1, y: 8 };
  it('finds an exit behind a tree', () => expect(tapTarget(pond, tree, exit)).toEqual(exit));
  it('finds the door of home behind the house', () => {
    expect(tapTarget(town, { x: 7, y: 2 }, { x: 7, y: 4 })).toEqual({ x: 7, y: 4 });
  });
  it('finds nothing else behind a tree', () => expect(tapTarget(pond, tree, open)).toEqual(tree));
  it('takes a tile that can be walked to at its word', () => expect(tapTarget(pond, open, exit)).toEqual(open));
  it('never leaves when a trainer is tapped', () => {
    const map = parseMap({ ...MAPS.pond!, npcs: [{ id: 'gold-kid', ...open }] });
    expect(tapTarget(map, open, exit)).toEqual(open);
  });
});

describe('peekSpot', () => {
  const field = parseMap({
    id: 'field',
    name: 'Field',
    rows: ['TTTTT', 'T""".', 'T".".', 'TTTTT'],
    warps: [],
    npcs: [{ id: 'gold-kid', x: 2, y: 2 }],
  });
  const up = { x: 0, y: -1 };
  const right = { x: 1, y: 0 };
  it('is in front when there is grass there', () => {
    expect(peekSpot(field, startWalk({ x: 1, y: 1 }, right))).toEqual({ x: 2, y: 1 });
  });
  it('is to the side when there is not', () => {
    expect(peekSpot(field, startWalk({ x: 2, y: 1 }, up))).toEqual({ x: 3, y: 1 });
  });
  it('is grass to the side before open ground in front', () => {
    expect(peekSpot(field, startWalk({ x: 3, y: 2 }, right))).toEqual({ x: 3, y: 1 });
  });
  it('is open ground when there is no other grass', () => {
    const patch = parseMap({ id: 'patch', name: 'Patch', rows: ['TTT', 'T"T', 'T.T'], warps: [] });
    expect(peekSpot(patch, startWalk({ x: 1, y: 1 }, up))).toEqual({ x: 1, y: 2 });
  });
});

describe('what a tile does', () => {
  it('knows home, exits and tall grass', () => {
    expect(arrivalAt(town, { x: 7, y: 4 })).toEqual({ kind: 'home' });
    expect(arrivalAt(town, { x: 9, y: 0 })).toEqual({ kind: 'exit', to: 'route', at: { x: 11, y: 16 } });
    expect(arrivalAt(parseMap(MAPS.route!), { x: 8, y: 2 })).toEqual({ kind: 'tallGrass' });
    expect(arrivalAt(town, START)).toBeNull();
  });
});

describe('the five areas', () => {
  it('can all be walked to from the start, through every exit', () => {
    const used = new Set<string>();
    const seen = new Set<string>();
    const visit = (id: string, from: Point) => {
      const map = parseMap(MAPS[id]!);
      seen.add(id);
      for (const exit of map.def.warps) {
        const name = `${id} ${exit.x},${exit.y}`;
        if (used.has(name)) continue;
        const { walk, tiles } = walkOut(walkTo(startWalk(from), map, exit));
        expect(walk.at, name).toEqual({ x: exit.x, y: exit.y });
        // Nobody is sent away before the tile they tapped.
        expect(tiles.filter((tile) => arrivalAt(map, tile)?.kind === 'exit')).toHaveLength(1);
        used.add(name);
        const arrival = arrivalAt(map, walk.at);
        if (arrival?.kind !== 'exit') throw new Error(`${name} is not an exit`);
        expect(arrivalAt(parseMap(MAPS[arrival.to]!), arrival.at)?.kind, name).not.toBe('exit');
        visit(arrival.to, arrival.at);
      }
    };
    visit(START.map, START);
    expect([...seen].sort()).toEqual(Object.keys(MAPS).sort());
    expect(used.size).toBe(Object.values(MAPS).flatMap((map) => map.warps).length);
  });
});

describe('turning', () => {
  it('is quite finished within half a second, however quickly pictures follow each other', () => {
    for (const ms of [8, 16, 33, 200]) {
      let angle = Math.PI / 2;
      for (let time = 0; time < 500; time += ms) angle = turnTowards(angle, 0, ms);
      expect(angle, `${ms} ms a picture`).toBe(0);
    }
  });

  it('goes little by little, the short way round', () => {
    const angle = turnTowards(3, -3, 16);
    expect(angle).toBeGreaterThan(3);
    expect(angle).toBeLessThan(2 * Math.PI - 3);
  });
});
