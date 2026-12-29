// A box of coloured blocks, and turning it into triangles to draw.
// Knows nothing about Three.js, so it can be tested without a screen.

/** Blocks at whole-number (x, y, z): x goes right, y goes up, z comes towards you. Colours are 0xrrggbb. */
export class VoxelGrid {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  /** Colour + 1, so 0 can mean "no block here" and black still works. */
  private readonly cells: Uint32Array;

  constructor(width: number, height: number, depth: number) {
    this.width = width;
    this.height = height;
    this.depth = depth;
    this.cells = new Uint32Array(width * height * depth);
  }

  private index(x: number, y: number, z: number): number {
    if (x < 0 || y < 0 || z < 0 || x >= this.width || y >= this.height || z >= this.depth) return -1;
    return x + this.width * (z + this.depth * y);
  }

  /** Blocks outside the grid are left out. */
  set(x: number, y: number, z: number, color: number | null): void {
    const i = this.index(x, y, z);
    if (i >= 0) this.cells[i] = color === null ? 0 : color + 1;
  }

  get(x: number, y: number, z: number): number | null {
    const cell = this.cells[this.index(x, y, z)];
    return cell ? cell - 1 : null;
  }

  /** Fills every block from one corner to the other, both included. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number | null): void {
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) this.set(x, y, z, color);
      }
    }
  }
}

export interface VoxelMesh {
  positions: number[];
  normals: number[];
  /** Linear (not sRGB) red, green, blue per corner, already darkened where blocks meet. */
  colors: number[];
  indices: number[];
}

type Triple = [number, number, number];
type Axis = 0 | 1 | 2;

/** The way a side of a block faces, and the two directions along it. */
interface Side {
  out: Triple;
  /** Going round the corners u-then-v turns the front of the triangles outwards. */
  u: Triple;
  v: Triple;
}

const along = (axis: Axis, by: number): Triple => [axis === 0 ? by : 0, axis === 1 ? by : 0, axis === 2 ? by : 0];
const SIDES: readonly Side[] = ([0, 1, 2] as const).flatMap((axis) => {
  const next = ((axis + 1) % 3) as Axis;
  const last = ((axis + 2) % 3) as Axis;
  return [
    { out: along(axis, 1), u: along(next, 1), v: along(last, 1) },
    { out: along(axis, -1), u: along(last, 1), v: along(next, 1) },
  ];
});
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

/**
 * How far a joined piece reaches over its neighbours, in blocks. The corners of the
 * small ones beside it lie along its edge, where rounding would leave tiny gaps to
 * see the sky through. Where colours meet, the two pieces share that strip, so it is
 * kept far thinner than a pixel. Programs that draw without a graphics card round to
 * a sixteenth of a pixel, and need more: at 0.03 a dot of sky was still seen in one
 * picture out of 25, at 0.05 in none of 200.
 */
const OVERLAP = { fine: 0.002, coarse: 0.05 } as const;

/** How bright a corner is with 0 to 3 blocks crowding it. */
const CROWDED = [1, 0.82, 0.68, 0.55] as const;

const toLinear = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Colour + 1 of each block, with an empty rim, so that no neighbour is ever outside it. */
function withRim(grid: VoxelGrid) {
  const [rowStep, layerStep] = [grid.width + 2, (grid.width + 2) * (grid.depth + 2)];
  const start = 1 + rowStep + layerStep;
  const blocks = new Uint32Array(layerStep * (grid.height + 2));
  for (let y = 0; y < grid.height; y += 1) {
    for (let z = 0; z < grid.depth; z += 1) {
      for (let x = 0; x < grid.width; x += 1) {
        const color = grid.get(x, y, z);
        if (color !== null) blocks[start + x + y * layerStep + z * rowStep] = color + 1;
      }
    }
  }
  return { blocks, start, steps: [1, layerStep, rowStep] as Triple };
}

/**
 * Finds the outside of all the blocks, layer by layer, and joins neighbouring sides
 * that look the same into rectangles, as few as is easy.
 */
function eachPiece(
  grid: VoxelGrid,
  skip: (out: Triple, layer: number) => boolean,
  /**
   * A number above 0 for how a side looks, the same for sides that look the same. Two
   * neighbours agree about the corners they share, so if they look the same, they do
   * not change from one to the other, and nor does the piece they make. Given the block, the empty place in front of it, and the steps along u and v.
   */
  lookOf: (blocks: Uint32Array, block: number, front: number, uStep: number, vStep: number) => number,
  add: (corners: readonly Triple[], out: Triple, look: number) => void,
): void {
  const { blocks, start, steps } = withRim(grid);
  const sizes: Triple = [grid.width, grid.height, grid.depth];
  for (const { out, u, v } of SIDES) {
    const [outAxis, uAxis, vAxis] = [out, u, v].map((way) => way.findIndex(Boolean) as Axis) as [Axis, Axis, Axis];
    const [deep, wide, high] = [sizes[outAxis], sizes[uAxis], sizes[vAxis]];
    const [outStep, uStep, vStep] = [steps[outAxis], steps[uAxis], steps[vAxis]];
    const facing = out[outAxis];
    /** How each side of this layer looks, row by row. 0 is no side, or one that is in a piece already. */
    const looks = new Float64Array(wide * high);
    for (let d = 0; d < deep; d += 1) {
      if (skip(out, d)) continue;
      let any = false;
      for (let b = 0; b < high; b += 1) {
        let block = start + d * outStep + b * vStep;
        for (let a = 0; a < wide; a += 1, block += uStep) {
          const front = block + facing * outStep;
          if (!blocks[block] || blocks[front]) continue;
          looks[b * wide + a] = lookOf(blocks, block, front, uStep, vStep);
          any = true;
        }
      }
      if (!any) continue;
      for (let b = 0; b < high; b += 1) {
        for (let a = 0; a < wide; a += 1) {
          const look = looks[b * wide + a]!;
          if (!look) continue;
          let right = a + 1;
          while (right < wide && looks[b * wide + right] === look) right += 1;
          let top = b + 1;
          for (; top < high; top += 1) {
            let i = a;
            while (i < right && looks[top * wide + i] === look) i += 1;
            if (i < right) break;
          }
          for (let row = b; row < top; row += 1) looks.fill(0, row * wide + a, row * wide + right);
          const corners = CORNERS.map(([cu, cv]) => {
            const corner: Triple = [0, 0, 0];
            // Sides facing right, up or towards you sit one block further along.
            corner[outAxis] = d + Math.max(0, facing);
            corner[uAxis] = cu ? right : a;
            corner[vAxis] = cv ? top : b;
            return corner;
          });
          add(corners, out, look);
        }
      }
    }
  }
}

/** How crowded the four corners of a side are, 0 to 3 each, in one number below 256. */
function crowding(blocks: Uint32Array, front: number, uStep: number, vStep: number): number {
  let crowds = 0;
  CORNERS.forEach(([cu, cv], corner) => {
    const [du, dv] = [cu ? uStep : -uStep, cv ? vStep : -vStep];
    const [besideU, besideV, diagonal] = [blocks[front + du], blocks[front + dv], blocks[front + du + dv]].map((block) => (block ? 1 : 0)) as Triple;
    const crowd = besideU && besideV ? 3 : besideU + besideV + diagonal;
    crowds += crowd << (corner * 2);
  });
  return crowds;
}
type Crowd = 0 | 1 | 2 | 3;
const crowdsOf = (crowds: number) => [0, 2, 4, 6].map((shift) => (crowds >> shift) & 3) as [Crowd, Crowd, Crowd, Crowd];

export interface MeshOptions {
  /** Skips every underside, for what is only ever seen from above. */
  fromAbove?: boolean;
  /** For drawing without a graphics card, which is less exact. */
  coarse?: boolean;
}

/** The outside of all the blocks. One block is 1 x 1 x 1; sides that touch another block are skipped. */
export function meshVoxels(grid: VoxelGrid, { fromAbove = false, coarse = false }: MeshOptions = {}): VoxelMesh {
  const overlap = coarse ? OVERLAP.coarse : OVERLAP.fine;
  const mesh: VoxelMesh = { positions: [], normals: [], colors: [], indices: [] };
  eachPiece(
    grid,
    (out) => fromAbove && out[1] < 0,
    (blocks, block, front, uStep, vStep) => blocks[block]! * 256 + crowding(blocks, front, uStep, vStep),
    (corners, out, look) => {
      const first = mesh.positions.length / 3;
      const color = Math.floor(look / 256) - 1;
      const rgb = [toLinear(color >> 16), toLinear((color >> 8) & 255), toLinear(color & 255)];
      const shades = crowdsOf(look % 256).map((crowd) => CROWDED[crowd]) as [number, number, number, number];
      const middle = [0, 1, 2].map((axis) => (corners[0]![axis]! + corners[2]![axis]!) / 2);
      corners.forEach((corner, i) => {
        mesh.positions.push(...corner.map((at, axis) => at + Math.sign(at - middle[axis]!) * overlap));
        mesh.normals.push(...out);
        mesh.colors.push(...rgb.map((channel) => channel * shades[i]!));
      });
      // Cut the square so a single dark corner stays in its own triangle.
      const order = shades[0] + shades[2] >= shades[1] + shades[3] ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3];
      for (const corner of order) mesh.indices.push(first + corner);
    },
  );
  return mesh;
}

/** The same outside with no colours, all that a shadow needs. A wall of many blocks is one piece. */
export function outline(grid: VoxelGrid): Pick<VoxelMesh, 'positions' | 'indices'> {
  const positions: number[] = [];
  const indices: number[] = [];
  eachPiece(
    grid,
    // Nothing ever lies under the lowest blocks.
    (out, layer) => layer === 0 && out[1] < 0,
    () => 1,
    (corners) => {
      const first = positions.length / 3;
      for (const corner of corners) positions.push(...corner);
      for (const corner of [0, 1, 2, 0, 2, 3]) indices.push(first + corner);
    },
  );
  return { positions, indices };
}
