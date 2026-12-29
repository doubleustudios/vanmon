// Turns any flat creature picture into a block model, with no hand-made art:
// a cushion with rounded edges, and the face on the front only.

import { VoxelGrid } from './grid.ts';

/**
 * Shrinks a square picture (RGBA bytes, `size` across) to `n` x `n` cells, top row first.
 * Each cell takes its most common colour, so thin outlines and eyes stay crisp instead of going muddy.
 */
export function shrinkPicture(rgba: Uint8ClampedArray, size: number, n: number): (number | null)[] {
  const cells: (number | null)[] = [];
  for (let cellY = 0; cellY < n; cellY += 1) {
    for (let cellX = 0; cellX < n; cellX += 1) {
      const x0 = Math.floor((cellX * size) / n);
      const x1 = Math.max(x0 + 1, Math.floor(((cellX + 1) * size) / n));
      const y0 = Math.floor((cellY * size) / n);
      const y1 = Math.max(y0 + 1, Math.floor(((cellY + 1) * size) / n));
      // Nearly equal colours (soft edges) count together.
      const groups = new Map<number, { count: number; r: number; g: number; b: number }>();
      let solid = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const i = (y * size + x) * 4;
          const [r, g, b, a] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!, rgba[i + 3]!];
          if (a < 128) continue;
          solid += 1;
          const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
          const group = groups.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
          group.count += 1;
          group.r += r;
          group.g += g;
          group.b += b;
          groups.set(key, group);
        }
      }
      if (solid * 2 < (x1 - x0) * (y1 - y0)) {
        cells.push(null);
        continue;
      }
      const top = [...groups.values()].reduce((one, two) => (two.count > one.count ? two : one));
      const mean = (sum: number) => Math.round(sum / top.count);
      cells.push((mean(top.r) << 16) | (mean(top.g) << 8) | mean(top.b));
    }
  }
  return cells;
}

const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** `cells` is an n x n picture, top row first; null is see-through. The front of the model faces +z. */
export function voxelizePicture(cells: readonly (number | null)[], n: number): VoxelGrid {
  // How far each cell is from the outside (1 = right at the edge), spreading inwards.
  // The back is painted as it spreads: cells near the edge keep their own colour and
  // everything further in copies its neighbour, which leaves out eyes, mouths and bellies.
  const rim = Math.max(2, Math.round(n * 0.07));
  const distance = new Uint16Array(n * n);
  const back = [...cells];
  const isSolid = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && cells[y * n + x] !== null;
  const queue: [number, number][] = [];
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (isSolid(x, y) && BESIDE.some(([dx, dy]) => !isSolid(x + dx, y + dy))) {
        distance[y * n + x] = 1;
        queue.push([x, y]);
      }
    }
  }
  for (const [x, y] of queue) {
    const from = y * n + x;
    for (const [dx, dy] of BESIDE) {
      const to = (y + dy) * n + x + dx;
      if (!isSolid(x + dx, y + dy) || distance[to]! > 0) continue;
      distance[to] = distance[from]! + 1;
      if (distance[to]! > rim) back[to] = back[from]!;
      queue.push([x + dx, y + dy]);
    }
  }

  const fattest = Math.max(3, Math.round(n * 0.12));
  const grid = new VoxelGrid(n, n, fattest * 2);
  cells.forEach((front, i) => {
    if (front === null) return;
    const x = i % n;
    const y = n - 1 - Math.floor(i / n); // pictures count down from the top, blocks up from the ground
    // Rounded for the first few cells, then flat, so the face is not bent out of shape.
    const half = Math.min(fattest, distance[i]! + 1);
    grid.box(x, y, fattest, x, y, fattest + half - 1, front);
    grid.box(x, y, fattest - half, x, y, fattest - 1, back[i]!);
  });
  return grid;
}
