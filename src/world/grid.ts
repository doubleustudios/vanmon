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

/** How bright a corner is with 0 to 3 blocks crowding it. */
const CROWDED = [1, 0.82, 0.68, 0.55] as const;

const toLinear = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/**
 * The outside of all the blocks. One block is 1 x 1 x 1; sides that touch another block are skipped.
 * `onFloor` also skips the underside of the lowest blocks, for what is only ever seen from above.
 */
export function meshVoxels(grid: VoxelGrid, onFloor = false): VoxelMesh {
  const mesh: VoxelMesh = { positions: [], normals: [], colors: [], indices: [] };
  const filled = (x: number, y: number, z: number) => (grid.get(x, y, z) === null ? 0 : 1);

  const addSide = (x: number, y: number, z: number, { out, u, v }: Side, rgb: Triple) => {
    // The empty space in front of this side; its neighbours are what crowds the corners.
    const [fx, fy, fz] = [x + out[0], y + out[1], z + out[2]];
    // Sides facing right, up or towards you sit one block further along.
    const [bx, by, bz] = [x + Math.max(0, out[0]), y + Math.max(0, out[1]), z + Math.max(0, out[2])];
    const first = mesh.positions.length / 3;
    const shades = CORNERS.map(([cu, cv]) => {
      mesh.positions.push(bx + u[0] * cu + v[0] * cv, by + u[1] * cu + v[1] * cv, bz + u[2] * cu + v[2] * cv);
      mesh.normals.push(...out);
      const [du, dv] = [cu ? 1 : -1, cv ? 1 : -1];
      const besideU = filled(fx + u[0] * du, fy + u[1] * du, fz + u[2] * du);
      const besideV = filled(fx + v[0] * dv, fy + v[1] * dv, fz + v[2] * dv);
      const diagonal = filled(
        fx + u[0] * du + v[0] * dv,
        fy + u[1] * du + v[1] * dv,
        fz + u[2] * du + v[2] * dv,
      );
      const crowd = besideU && besideV ? 3 : besideU + besideV + diagonal;
      const shade = CROWDED[crowd as 0 | 1 | 2 | 3];
      mesh.colors.push(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade);
      return shade;
    }) as [number, number, number, number];
    // Cut the square so a single dark corner stays in its own triangle.
    const order = shades[0] + shades[2] >= shades[1] + shades[3] ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3];
    for (const corner of order) mesh.indices.push(first + corner);
  };

  for (let y = 0; y < grid.height; y += 1) {
    for (let z = 0; z < grid.depth; z += 1) {
      for (let x = 0; x < grid.width; x += 1) {
        const color = grid.get(x, y, z);
        if (color === null) continue;
        const rgb: Triple = [toLinear(color >> 16), toLinear((color >> 8) & 255), toLinear(color & 255)];
        for (const side of SIDES) {
          if (onFloor && y === 0 && side.out[1] < 0) continue;
          if (!filled(x + side.out[0], y + side.out[1], z + side.out[2])) addSide(x, y, z, side, rgb);
        }
      }
    }
  }
  return mesh;
}

/**
 * The same outside, in as few flat pieces as is easy, with no colours: all that
 * a shadow needs. A wall of many blocks is one piece.
 */
export function outline(grid: VoxelGrid): Pick<VoxelMesh, 'positions' | 'indices'> {
  const positions: number[] = [];
  const indices: number[] = [];
  const sizes: Triple = [grid.width, grid.height, grid.depth];
  // Where the blocks are, with an empty rim, so that no neighbour is ever outside it.
  const [rowStep, layerStep] = [grid.width + 2, (grid.width + 2) * (grid.depth + 2)];
  const steps: Triple = [1, layerStep, rowStep];
  const start = 1 + rowStep + layerStep;
  const blocks = new Uint8Array(layerStep * (grid.height + 2));
  for (let y = 0; y < grid.height; y += 1) {
    for (let z = 0; z < grid.depth; z += 1) {
      for (let x = 0; x < grid.width; x += 1) {
        if (grid.get(x, y, z) !== null) blocks[start + x + y * layerStep + z * rowStep] = 1;
      }
    }
  }

  for (const { out, u, v } of SIDES) {
    const [outAxis, uAxis, vAxis] = [out, u, v].map((way) => way.findIndex(Boolean) as Axis) as [Axis, Axis, Axis];
    const [deep, wide, high] = [sizes[outAxis], sizes[uAxis], sizes[vAxis]];
    const [outStep, uStep, vStep] = [steps[outAxis], steps[uAxis], steps[vAxis]];
    const facing = out[outAxis];
    /** The sides of this layer that can be seen and are in no piece yet. */
    const open = new Uint8Array(wide * high);
    // Nothing ever lies under the lowest blocks.
    for (let d = outAxis === 1 && facing < 0 ? 1 : 0; d < deep; d += 1) {
      let any = false;
      for (let b = 0; b < high; b += 1) {
        let block = start + d * outStep + b * vStep;
        for (let a = 0; a < wide; a += 1, block += uStep) {
          if (!blocks[block] || blocks[block + facing * outStep]) continue;
          open[b * wide + a] = 1;
          any = true;
        }
      }
      if (!any) continue;
      for (let b = 0; b < high; b += 1) {
        for (let a = 0; a < wide; a += 1) {
          if (!open[b * wide + a]) continue;
          let right = a + 1;
          while (right < wide && open[b * wide + right]) right += 1;
          let top = b + 1;
          for (; top < high; top += 1) {
            let i = a;
            while (i < right && open[top * wide + i]) i += 1;
            if (i < right) break;
          }
          for (let row = b; row < top; row += 1) open.fill(0, row * wide + a, row * wide + right);
          const first = positions.length / 3;
          for (const [cu, cv] of CORNERS) {
            const corner: Triple = [0, 0, 0];
            corner[outAxis] = d + Math.max(0, facing);
            corner[uAxis] = cu ? right : a;
            corner[vAxis] = cv ? top : b;
            positions.push(...corner);
          }
          for (const corner of [0, 1, 2, 0, 2, 3]) indices.push(first + corner);
        }
      }
    }
  }
  return { positions, indices };
}
