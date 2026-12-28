import { describe, expect, it } from 'vitest';
import { MAPS } from '../data/maps.ts';
import { parseMap } from '../logic/map.ts';
import { buildArea, GROUND, VOXELS } from './build-area.ts';

// What a child sees must match where they can walk.
describe('buildArea: Home Town', () => {
  const map = parseMap({ ...MAPS.town!, npcs: [] });
  const area = buildArea(map);

  /** Is there any block in this tile between two heights above the ground? */
  const blocked = (tx: number, ty: number, from: number, to: number) => {
    for (let x = 0; x < VOXELS; x += 1) {
      for (let z = 0; z < VOXELS; z += 1) {
        for (let y = from; y <= to; y += 1) {
          if (area.get(tx * VOXELS + x, GROUND + y, ty * VOXELS + z) !== null) return true;
        }
      }
    }
    return false;
  };

  it('puts a roof on the house, door included', () => {
    const wallTop = 10;
    for (const [x, y] of [[5, 2], [8, 3], [7, 4]] as const) {
      expect(blocked(x, y, wallTop + 1, wallTop + 4)).toBe(true);
    }
    expect(blocked(12, 6, 0, 20)).toBe(false);
  });

  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      const kind = map.tileAt(x, y)!;
      it(`(${x}, ${y}) ${kind}`, () => {
        const middle = (height: number) => area.get(x * VOXELS + 4, GROUND + height, y * VOXELS + 4);
        if (map.isWalkable(x, y)) {
          // Room for the player; only plants may poke up a little.
          expect(blocked(x, y, kind === 'flowers' || kind === 'tallGrass' ? 2 : 0, 8)).toBe(false);
          expect(middle(-1)).not.toBeNull();
        } else if (kind === 'water') {
          expect(middle(-1)).toBeNull(); // sunk below the ground
          expect(middle(-2)).not.toBeNull();
        } else {
          expect(blocked(x, y, 2, 8)).toBe(true);
        }
      });
    }
  }
});
