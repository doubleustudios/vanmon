import { describe, expect, it } from 'vitest';
import { meshVoxels, VoxelGrid } from './grid.ts';

const faces = (g: VoxelGrid) => meshVoxels(g).indices.length / 6;

describe('meshVoxels', () => {
  it('draws only the faces you can see', () => {
    const g = new VoxelGrid(4, 4, 4);
    expect(faces(g)).toBe(0);
    g.set(1, 1, 1, 0xff0000);
    expect(faces(g)).toBe(6);
    g.set(2, 1, 1, 0xff0000); // the two touching sides are hidden
    expect(faces(g)).toBe(10);
  });

  it('points every triangle outwards, so none are invisible from outside', () => {
    // A block standing on a floor: its shadowed corners make both ways of cutting a square happen.
    const g = new VoxelGrid(3, 2, 3);
    g.box(0, 0, 0, 2, 0, 2, 0xffffff);
    g.set(1, 1, 1, 0xffffff);
    const { positions: p, normals: n, indices } = meshVoxels(g);
    const at = (i: number) => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!] as const;
    for (let t = 0; t < indices.length; t += 3) {
      const [a, b, c] = [at(indices[t]!), at(indices[t + 1]!), at(indices[t + 2]!)];
      const less = (one: typeof a) => [one[0] - a[0], one[1] - a[1], one[2] - a[2]] as const;
      const [u, w] = [less(b), less(c)];
      const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const normal = [0, 1, 2].map((i) => n[indices[t]! * 3 + i]!);
      expect(cross).toEqual(normal.map((v) => expect.closeTo(v, 5)));
    }
  });

  it('darkens a corner where blocks meet, and keeps black apart from empty', () => {
    const g = new VoxelGrid(3, 2, 3);
    for (let x = 0; x < 3; x += 1) for (let z = 0; z < 3; z += 1) g.set(x, 0, z, 0xffffff);
    expect(Math.min(...meshVoxels(g).colors)).toBe(1);
    g.set(1, 1, 1, 0xffffff);
    const { positions: p, normals: n, colors } = meshVoxels(g);
    expect(Math.min(...colors)).toBeLessThan(1);
    // On top of the floor, only corners touching the block are dark.
    let dark = 0;
    for (let i = 0; i < p.length / 3; i += 1) {
      if (n[i * 3 + 1] !== 1 || p[i * 3 + 1] !== 1) continue;
      const touching = [1, 2].includes(p[i * 3]!) && [1, 2].includes(p[i * 3 + 2]!);
      expect(colors[i * 3]! < 1).toBe(touching);
      if (touching) dark += 1;
    }
    expect(dark).toBeGreaterThan(0);

    const black = new VoxelGrid(1, 1, 1);
    black.set(0, 0, 0, 0x000000);
    expect(faces(black)).toBe(6);
  });

  it('gives colors in the linear form the screen code expects', () => {
    const g = new VoxelGrid(1, 1, 1);
    g.set(0, 0, 0, 0x80ff00);
    const [r, green, b] = meshVoxels(g).colors;
    expect([r, green, b]).toEqual([expect.closeTo(0.216, 3), 1, 0]);
  });

  it('ignores blocks set outside the grid', () => {
    const g = new VoxelGrid(2, 2, 2);
    g.set(-1, 0, 0, 0xffffff);
    g.set(2, 0, 0, 0xffffff);
    expect(faces(g)).toBe(0);
  });
});
