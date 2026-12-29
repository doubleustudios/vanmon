import { describe, expect, it } from 'vitest';
import { meshVoxels, outline, VoxelGrid, type VoxelMesh } from './grid.ts';

type Mesh = Pick<VoxelMesh, 'positions' | 'indices'> & Partial<VoxelMesh>;

const range = (length: number) => Array.from({ length }, (_, i) => i);

/** Without the hair by which joined pieces overlap. */
const whole = (positions: readonly number[]) => positions.map(Math.round);

/**
 * Cuts the pieces of a mesh into the sides of single blocks. Each is told as the way
 * it faces, where it starts, and the colours of its corners.
 */
function squares({ positions: exact, indices, colors }: Mesh): string[] {
  const positions = whole(exact);
  return range(indices.length / 6).flatMap((piece) => {
    const corners = [...new Set(indices.slice(piece * 6, piece * 6 + 6))].sort((a, b) => a - b);
    const [a, b, c, d] = corners.map((n) => positions.slice(n * 3, n * 3 + 3)) as [number[], number[], number[], number[]];
    const paint = corners.map((n) => colors?.slice(n * 3, n * 3 + 3) ?? []) as [number[], number[], number[], number[]];
    const less = (one: number[], two: number[]) => one.map((n, k) => n - two[k]!);
    const [u, v] = [less(b, a), less(d, a)];
    expect(less(c, b)).toEqual(v);
    const [long, high] = [u, v].map((way) => Math.max(...way)) as [number, number];
    const out = [0, 1, 2].map((k) => Math.sign(u[(k + 1) % 3]! * v[(k + 2) % 3]! - u[(k + 2) % 3]! * v[(k + 1) % 3]!));
    const colorAt = (s: number, t: number) =>
      paint[0].map((n, k) => (n * (1 - s) + paint[1][k]! * s) * (1 - t) + (paint[3][k]! * (1 - s) + paint[2][k]! * s) * t);
    return range(long).flatMap((i) =>
      range(high).map((j) => {
        const at = a.map((n, k) => n + (u[k]! / long) * i + (v[k]! / high) * j);
        const look = CORNERS.map(([s, t]) => colorAt((i + s) / long, (j + t) / high).map((n) => n.toFixed(4)).join(' '));
        return `${out} at ${at}: ${look.join(', ')}`;
      }),
    );
  });
}
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

const pieces = ({ indices }: Mesh) => indices.length / 6;
const faces = (g: VoxelGrid) => squares(meshVoxels(g)).length;

/** Each block meshed on its own, so nothing can be joined, but with its neighbours to darken it. */
function oneByOne(g: VoxelGrid): string[] {
  const ways = [-1, 0, 1];
  const all: string[] = [];
  for (const x of range(g.width)) {
    for (const y of range(g.height)) {
      for (const z of range(g.depth)) {
        if (g.get(x, y, z) === null) continue;
        // Its neighbours in other colours each, so that none of them looks like it.
        const near = new VoxelGrid(3, 3, 3);
        for (const i of ways) for (const j of ways) for (const k of ways) {
          if (g.get(x + i, y + j, z + k) !== null) near.set(i + 1, j + 1, k + 1, 0x010101 * (1 + (i + 1) * 9 + (j + 1) * 3 + k + 1));
        }
        near.set(1, 1, 1, g.get(x, y, z));
        for (const side of squares(meshVoxels(near))) {
          const [, out, at, look] = /^(.*) at (.*): (.*)$/.exec(side)!;
          const [start, way] = [at, out].map((three) => three!.split(',').map(Number)) as [number[], number[]];
          // Only the sides of the middle block.
          if (!start.every((n, k) => n === 1 + Math.max(0, way[k]!))) continue;
          all.push(`${out} at ${start.map((n, k) => n - 1 + [x, y, z][k]!)}: ${look}`);
        }
      }
    }
  }
  return all.sort();
}

describe('meshVoxels', () => {
  it('draws only the faces you can see', () => {
    const g = new VoxelGrid(4, 4, 4);
    expect(faces(g)).toBe(0);
    g.set(1, 1, 1, 0xff0000);
    expect(faces(g)).toBe(6);
    g.set(2, 1, 1, 0xff0000); // the two touching sides are hidden
    expect(faces(g)).toBe(10);
  });

  it('leaves out every underside for what is only seen from above', () => {
    const g = new VoxelGrid(3, 3, 1);
    g.box(0, 0, 0, 0, 1, 0, 0xff0000);
    g.set(2, 2, 0, 0xff0000); // in the air
    const all = squares(meshVoxels(g));
    expect(all).toHaveLength(16);
    expect(squares(meshVoxels(g, { fromAbove: true }))).toEqual(all.filter((side) => !side.startsWith('0,-1,0')));
  });

  it('joins sides next to each other that look the same', () => {
    const g = new VoxelGrid(8, 1, 6);
    g.box(0, 0, 0, 7, 0, 5, 0xffffff);
    expect(pieces(meshVoxels(g))).toBe(6);
    // A wall across the floor darkens it all along, a little less at its two ends.
    const walled = new VoxelGrid(8, 3, 6);
    walled.box(0, 0, 0, 7, 0, 5, 0xffffff);
    walled.box(0, 1, 2, 7, 2, 2, 0xffffff);
    const ups = squares(meshVoxels(walled)).filter((side) => side.startsWith('0,1,0'));
    expect(ups).toHaveLength(8 * 6);
    const { normals, indices } = meshVoxels(walled);
    // A strip and two ends on each side, the floor beyond each, and the top of the wall.
    expect(range(indices.length / 6).filter((i) => normals[indices[i * 6]! * 3 + 1] === 1)).toHaveLength(9);
  });

  it.each([
    // Too little for anyone to see: a block is about 17 of an iPad's pixels.
    ['a graphics card', false, 0.001, 0.004],
    // A block is about 4 pixels then, and less when seen at a slant. The drawing is exact to a sixteenth of one.
    ['no graphics card', true, 1 / 16 / 4, 0.05],
  ])('lets a joined piece overlap its neighbours by a hair with %s', (_, coarse, least, most) => {
    const g = new VoxelGrid(4, 1, 2);
    g.box(0, 0, 0, 3, 0, 0, 0xffffff);
    for (const x of range(4)) g.set(x, 0, 1, 0x100000 * (x + 1));
    const { positions, normals, indices } = meshVoxels(g, { coarse });
    const tops = range(indices.length / 6)
      .map((piece) => [...new Set(indices.slice(piece * 6, piece * 6 + 6))])
      .filter(([corner]) => normals[corner! * 3 + 1] === 1)
      .map((corners) => [0, 2].map((k) => corners.map((corner) => positions[corner * 3 + k]!)).map((at) => [Math.min(...at), Math.max(...at)]));
    const joined = tops.find(([across]) => across![1]! - across![0]! > 3)!;
    for (const [[low, high], [from, to]] of [[joined[0]!, [0, 4]], [joined[1]!, [0, 1]]] as const) {
      expect(from! - low!).toBeGreaterThan(least);
      expect(high! - to!).toBeGreaterThan(least);
      expect(from! - low!).toBeLessThan(most);
      expect(high! - to!).toBeLessThan(most);
    }
    // It stays flat, and does not lift off the block.
    expect(new Set(positions.filter((_, i) => i % 3 === 1 && normals[i] === 1))).toEqual(new Set([1]));
  });

  it('looks exactly the same as when each block is drawn alone', () => {
    const g = new VoxelGrid(9, 6, 8);
    g.box(0, 0, 0, 8, 1, 7, 0x40a040);
    g.box(2, 1, 1, 4, 1, 2, null); // a pond
    g.box(5, 2, 2, 7, 4, 5, 0xffeecc); // a house
    g.box(5, 2, 5, 6, 3, 5, null); // its doorway
    g.box(1, 4, 4, 3, 5, 6, 0x208020); // leaves in the air
    g.set(0, 2, 7, 0xff00ff);
    g.set(7, 1, 7, 0x208020);
    const mesh = meshVoxels(g);
    expect(squares(mesh).sort()).toEqual(oneByOne(g));
    expect(pieces(mesh)).toBeLessThan(squares(mesh).length / 2);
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
      const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]].map(Math.sign);
      const normal = [0, 1, 2].map((i) => n[indices[t]! * 3 + i]!);
      expect(cross).toEqual(normal.map((v) => expect.closeTo(v, 5)));
    }
  });

  it('darkens a corner where blocks meet, and keeps black apart from empty', () => {
    const g = new VoxelGrid(3, 2, 3);
    for (let x = 0; x < 3; x += 1) for (let z = 0; z < 3; z += 1) g.set(x, 0, z, 0xffffff);
    expect(Math.min(...meshVoxels(g).colors)).toBe(1);
    g.set(1, 1, 1, 0xffffff);
    const { positions, normals: n, colors } = meshVoxels(g);
    const p = whole(positions);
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

  it.each([
    ['nothing', [], 1],
    ['a block beside it', [[0, 1]], 0.82],
    ['a block across the corner', [[0, 0]], 0.82],
    ['a block beside it and one across', [[0, 1], [0, 0]], 0.68],
    // Whatever is in the corner behind them cannot be seen.
    ['a block on both sides', [[0, 1], [1, 0]], 0.55],
    ['blocks all round', [[0, 1], [1, 0], [0, 0]], 0.55],
  ] as const)('darkens the corner of a floor with %s', (_, blocks, shade) => {
    const g = new VoxelGrid(3, 2, 3);
    g.box(0, 0, 0, 2, 0, 2, 0xffffff);
    for (const [x, z] of blocks) g.set(x, 1, z, 0xff0000);
    const top = squares(meshVoxels(g)).find((side) => side.startsWith('0,1,0 at 1,1,1:'))!;
    const shades = top.split(': ')[1]!.split(', ').map((corner) => Number(corner.split(' ')[0]));
    // The corner where all of them meet comes first.
    expect(shades[0]).toBeCloseTo(shade, 4);
    expect(shades[2]).toBe(1);
  });

  it('cuts a square so that one dark corner stays in its own triangle', () => {
    // A block at one corner of a floor tile, tried at each corner in turn.
    for (const [bx, bz] of [[0, 0], [2, 0], [0, 2], [2, 2]] as const) {
      const g = new VoxelGrid(3, 2, 3);
      g.box(0, 0, 0, 2, 0, 2, 0xffffff);
      g.set(bx, 1, bz, 0xffffff);
      const { positions, normals: n, colors, indices } = meshVoxels(g);
      const p = whole(positions);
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
  it('covers exactly the same sides, each once, facing the same way', () => {
    const g = new VoxelGrid(7, 6, 5);
    g.box(0, 0, 0, 6, 1, 4, 0xffffff);
    g.box(2, 1, 1, 3, 1, 2, null); // a pond
    g.box(4, 2, 1, 6, 4, 3, 0xff0000);
    g.set(5, 4, 2, null);
    g.set(1, 4, 1, 0x00ff00); // in the air
    const { positions, indices } = meshVoxels(g);
    // The underside of the lowest blocks is left out.
    const sides = squares({ positions, indices }).filter((side) => !/^0,-1,0 at \d+,0,/.test(side));
    expect(squares(outline(g)).sort()).toEqual(sides.sort());
  });

  it('makes one piece of a wall, whatever its colours', () => {
    const g = new VoxelGrid(8, 8, 1);
    g.box(0, 0, 0, 7, 7, 0, 0xffffff);
    g.set(3, 3, 0, 0xff0000);
    expect(outline(g).indices.length / 6).toBe(5); // the underside is left out
  });
});
