import { describe, expect, it } from 'vitest';
import { MAPS } from '../data/maps.ts';
import { toColorNumber } from '../kit/theme-css.ts';
import { parseMap } from '../logic/map.ts';
import { blockColors } from '../theme.ts';
import { buildArea, buildingAt, GROUND, roofTop, VOXELS } from './build-area.ts';

const WALL_TOP = 10;

// What a child sees must match where they can walk.
describe.each(Object.values(MAPS))('buildArea: $name', (def) => {
  const map = parseMap({ ...def, npcs: [] });
  const area = buildArea(map);
  const tiles = Array.from({ length: map.width * map.height }, (_, i) => {
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    return { x, y, kind: map.tileAt(x, y)!, name: `(${x}, ${y}) ${map.tileAt(x, y)}` };
  });
  type Tile = (typeof tiles)[number];

  /** Is there any block in this tile between two heights above the ground? */
  const blocked = (tile: Tile, from: number, to: number) => {
    for (let x = 0; x < VOXELS; x += 1) {
      for (let z = 0; z < VOXELS; z += 1) {
        for (let y = from; y <= to; y += 1) {
          if (area.get(tile.x * VOXELS + x, GROUND + y, tile.y * VOXELS + z) !== null) return true;
        }
      }
    }
    return false;
  };
  const middle = (tile: Tile, height: number) => area.get(tile.x * VOXELS + 4, GROUND + height, tile.y * VOXELS + 4) !== null;
  const wrong = (list: Tile[], fine: (tile: Tile) => boolean) => list.filter((tile) => !fine(tile)).map(({ name }) => name);

  it('leaves room for the player wherever they can walk', () => {
    const open = tiles.filter(({ x, y }) => map.isWalkable(x, y));
    expect(open.length).toBeGreaterThan(0);
    // Only plants may poke up a little.
    const plants = (tile: Tile) => (tile.kind === 'flowers' || tile.kind === 'tallGrass' ? 2 : 0);
    expect(wrong(open, (tile) => middle(tile, -1) && !blocked(tile, plants(tile), 8))).toEqual([]);
  });

  it('puts something in the way wherever they cannot, and sinks water below the ground', () => {
    const shut = tiles.filter(({ x, y }) => !map.isWalkable(x, y));
    const water = (tile: Tile) => !blocked(tile, -1, 20) && middle(tile, -2);
    // Fences are low; everything else reaches the ground and stands taller than the player.
    const solid = (tile: Tile) => blocked(tile, 0, 1) && blocked(tile, 2, 8) && (tile.kind === 'fence' || blocked(tile, 9, 10));
    expect(wrong(shut, (tile) => (tile.kind === 'water' ? water(tile) : solid(tile)))).toEqual([]);
  });

  it('leaves no gaps to see through in what is in the way', () => {
    const has = (tile: Tile, x: number, height: number, z: number) => area.get(tile.x * VOXELS + x, GROUND + height, tile.y * VOXELS + z) !== null;
    const every = (count: number, check: (i: number) => boolean) => Array.from({ length: count }, (_, i) => i).every(check);
    const whole: Partial<Record<Tile['kind'], (tile: Tile) => boolean>> = {
      wall: (tile) => every(VOXELS, (x) => every(VOXELS, (z) => every(WALL_TOP + 1, (y) => has(tile, x, y, z)))),
      house: (tile) => every(VOXELS, (x) => every(WALL_TOP + 1, (y) => has(tile, x, y, 0) && has(tile, x, y, VOXELS - 1))),
      // From the ground up into the leaves.
      tree: (tile) => every(9, (y) => has(tile, 4, y, 4)),
      // Posts, with rails from one side to the other.
      fence: (tile) => every(VOXELS, (x) => has(tile, x, 3, 3)) && every(5, (y) => has(tile, 1, y, 4)),
    };
    expect(wrong(tiles, (tile) => whole[tile.kind]?.(tile) ?? true)).toEqual([]);
  });

  it('shows a door at the back of every doorway, and wall above it', () => {
    const doors = tiles.filter(({ kind }) => kind === 'door');
    const door = ({ x, y }: Tile) => area.get(x * VOXELS + 4, GROUND + 3, y * VOXELS - 1);
    const wall = ({ x, y }: Tile) => area.get(x * VOXELS + 4, GROUND + WALL_TOP, y * VOXELS + 4);
    expect(wrong(doors, (tile) => door(tile) === toColorNumber(blockColors.wood))).toEqual([]);
    expect(wrong(doors, (tile) => wall(tile) === toColorNumber(blockColors.plaster))).toEqual([]);
  });

  it('puts a roof on every building, doors included, and on nothing else', () => {
    // A roof sticks out one block, so look at the middle of each tile.
    const roofed = ({ x, y }: Tile) => {
      for (let height = WALL_TOP + 1; height < 24; height += 1) {
        if (middle({ x, y } as Tile, height) || area.get(x * VOXELS + 4, GROUND + height, y * VOXELS + 1) !== null) return true;
      }
      return false;
    };
    const isBuilding = ({ kind }: Tile) => kind === 'house' || kind === 'door';
    const others = tiles.filter((tile) => !isBuilding(tile) && tile.kind !== 'tree');
    expect(wrong(tiles.filter(isBuilding), roofed)).toEqual([]);
    expect(wrong(others, (tile) => !roofed(tile))).toEqual([]);
  });

  it('knows how high each roof is, for the sign on top of it', () => {
    const ridge = (tile: Tile) => {
      const { back, front } = buildingAt(map, tile);
      const top = roofTop(front - back + 1);
      const z = ((back + front + 1) / 2) * VOXELS;
      const filled = (height: number) => area.get(tile.x * VOXELS + 4, GROUND + height, z) !== null;
      return filled(top - 1) && !filled(top);
    };
    expect(wrong(tiles.filter(({ kind }) => kind === 'house' || kind === 'door'), ridge)).toEqual([]);
  });
});
