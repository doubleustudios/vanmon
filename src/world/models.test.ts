import { describe, expect, it } from 'vitest';
import { VoxelGrid } from './grid.ts';
import { buildKid } from './kid.ts';
import { toModel } from './models.ts';

describe('toModel', () => {
  it('stands a model on the middle of its base, as tall as asked', () => {
    const grid = new VoxelGrid(4, 8, 2);
    grid.box(0, 0, 0, 3, 7, 1, 0xffffff);
    const { geometry } = toModel(grid, 2);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const near = (sizes: number[]) => sizes.map((size) => expect.closeTo(size, 2));
    expect([min.x, min.y, min.z]).toEqual(near([-0.5, 0, -0.25]));
    expect([max.x, max.y, max.z]).toEqual(near([0.5, 2, 0.25]));
    // Two triangles for each flat side.
    expect(geometry.index!.count).toBe(6 * 6);
  });
});

describe('the player', () => {
  it('is a kid with a face on the front and none on the back', () => {
    const kid = buildKid();
    const colorsAt = (z: number) => new Set(Array.from({ length: 6 }, (_, i) => kid.get(i + 2, 7, z)));
    expect(colorsAt(6).size).toBe(2); // skin and eyes
    expect(colorsAt(1).size).toBe(1);
    expect(kid.get(3, 0, 3)).not.toBeNull(); // feet on the ground
    expect(kid.get(4, kid.height - 1, 3)).not.toBeNull(); // cap at the very top
  });
});
