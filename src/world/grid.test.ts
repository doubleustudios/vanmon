import { describe, expect, it } from 'vitest';
import { meshVoxels, outline, VoxelGrid } from './grid.ts';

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

  it('leaves out only the underside of the lowest blocks for what stands on the floor', () => {
    const g = new VoxelGrid(3, 3, 1);
    g.box(0, 0, 0, 0, 1, 0, 0xff0000);
    g.set(2, 2, 0, 0xff0000); // in the air, where its underside casts a shadow
    expect(faces(g)).toBe(16);
    const { normals, positions, indices } = meshVoxels(g, true);
    expect(indices.length / 6).toBe(15);
    const undersides = normals.flatMap((n, i) => (i % 3 === 1 && n === -1 ? [positions[i]!] : []));
    expect(new Set(undersides)).toEqual(new Set([2]));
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

  it('cuts a square so that one dark corner stays in its own triangle', () => {
    // A block at one corner of a floor tile, tried at each corner in turn.
    for (const [bx, bz] of [[0, 0], [2, 0], [0, 2], [2, 2]] as const) {
      const g = new VoxelGrid(3, 2, 3);
      g.box(0, 0, 0, 2, 0, 2, 0xffffff);
      g.set(bx, 1, bz, 0xffffff);
      const { positions: p, normals: n, colors, indices } = meshVoxels(g);
      const isMiddleTop = (i: number) =>
        n[i * 3 + 1] === 1 && p[i * 3 + 1] === 1 && [1, 2].includes(p[i * 3]!) && [1, 2].includes(p[i * 3 + 2]!);
      const triangles = Array.from({ length: indices.length / 3 }, (_, t) => indices.slice(t * 3, t * 3 + 3));
      const middle = triangles.filter((corners) => corners.every(isMiddleTop));
      expect(middle).toHaveLength(2);
      expect(middle.filter((corners) => corners.some((i) => colors[i * 3]! < 1))).toHaveLength(1);
    }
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

describe('outline', () => {
  /** Every unit square of a mesh, as the way it faces and where its middle is. */
  const squares = ({ positions: p, indices }: { positions: number[]; indices: number[] }) => {
    const found: string[] = [];
    for (let i = 0; i < indices.length; i += 6) {
      const corners = indices.slice(i, i + 6).map((n) => p.slice(n * 3, n * 3 + 3));
      const [a, b, c] = corners as [number[], number[], number[]];
      const [one, two] = [b.map((n, k) => n - a[k]!), c.map((n, k) => n - a[k]!)];
      const facing = [0, 1, 2].map((k) => Math.sign(one[(k + 1) % 3]! * two[(k + 2) % 3]! - one[(k + 2) % 3]! * two[(k + 1) % 3]!));
      const [low, high] = [Math.min, Math.max].map((pick) => [0, 1, 2].map((k) => pick(...corners.map((corner) => corner[k]!))));
      const steps = (k: number) => Array.from({ length: Math.max(1, high![k]! - low![k]!) }, (_, n) => low![k]! + (high![k] === low![k] ? 0 : n + 0.5));
      for (const x of steps(0)) for (const y of steps(1)) for (const z of steps(2)) found.push(`${facing} at ${x} ${y} ${z}`);
    }
    return found.sort();
  };

  it('covers exactly the same sides, each once, facing the same way', () => {
    const g = new VoxelGrid(7, 6, 5);
    g.box(0, 0, 0, 6, 1, 4, 0xffffff);
    g.box(2, 1, 1, 3, 1, 2, null); // a pond
    g.box(4, 2, 1, 6, 4, 3, 0xff0000);
    g.set(5, 4, 2, null);
    g.set(1, 4, 1, 0x00ff00); // in the air
    // meshVoxels may cut a square the other way, so its triangles are put in one order.
    const { positions, indices } = meshVoxels(g, true);
    const each = indices.flatMap((_, i) => (i % 6 ? [] : [0, 1, 2, 0, 2, 3].map((corner) => Math.min(...indices.slice(i, i + 6)) + corner)));
    expect(squares(outline(g))).toEqual(squares({ positions, indices: each }));
  });

  it('makes one piece of a wall, whatever its colours', () => {
    const g = new VoxelGrid(8, 8, 1);
    g.box(0, 0, 0, 7, 7, 0, 0xffffff);
    g.set(3, 3, 0, 0xff0000);
    expect(outline(g).indices.length / 6).toBe(5); // the underside is left out
  });
});
