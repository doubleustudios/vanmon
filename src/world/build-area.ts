// Builds a map out of blocks. What they look like is in src/theme.ts.

import { toColorNumbers } from '../kit/theme-css.ts';
import type { GameMap, Point, TileKind } from '../logic/map.ts';
import { blockColors } from '../theme.ts';
import { VoxelGrid } from './grid.ts';

const color = toColorNumbers(blockColors);

/** Blocks along one side of a map tile. */
export const VOXELS = 8;
/** Layers of ground: the block at height GROUND is the first one above it. */
export const GROUND = 4;

const SKY_ROOM = 24;
const LAST = VOXELS - 1;
const WALL_TOP = 10;
/** The doorway: head room for the player, then wall above it. */
const DOOR_TOP = 8;

/** 0 to 1, always the same for the same spot. */
function speckle(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Sets blocks inside one tile; y = 0 is the first block above the ground. */
type Put = (x: number, y: number, z: number, paint: number | null) => void;

interface Spot {
  put: Put;
  map: GameMap;
  tx: number;
  ty: number;
}

type Build = (spot: Spot) => void;

function floor({ put, tx, ty }: Spot, main: number, dots: number, howMany = 0.08): void {
  for (let x = 0; x < VOXELS; x += 1) {
    for (let z = 0; z < VOXELS; z += 1) put(x, -1, z, speckle(tx * VOXELS + x, ty * VOXELS + z) < howMany ? dots : main);
  }
}

const grass: Build = (spot) => floor(spot, color.grass, color.grassDark, 0.14);

const isBuilding = (kind: TileKind | undefined) => kind === 'house' || kind === 'door';

const BUILD: Record<TileKind, Build> = {
  path: (spot) => floor(spot, color.path, color.pathDark),
  grass,
  tallGrass: (spot) => {
    floor(spot, color.meadow, color.meadowDark, 0.3);
    for (let x = 0; x < VOXELS; x += 2) {
      for (let z = 1; z < VOXELS; z += 3) {
        spot.put(x, 0, z, color.stem);
        if (speckle(spot.tx * 8 + x, spot.ty * 8 + z) > 0.4) spot.put(x, 1, z, color.blade);
      }
    }
  },
  flowers: (spot) => {
    grass(spot);
    for (const [x, z, petal] of [[1, 2, color.petalPink], [5, 1, color.petalYellow], [3, 5, color.petalWhite], [6, 6, color.petalPink]] as const) {
      spot.put(x, 0, z, color.stem);
      spot.put(x, 1, z, petal);
    }
  },
  tree: (spot) => {
    grass(spot);
    const { put, tx, ty } = spot;
    const lift = Math.floor(speckle(tx, ty) * 3); // not all the same height
    for (let y = 0; y < 5 + lift; y += 1) for (const x of [3, 4]) for (const z of [3, 4]) put(x, y, z, color.trunk);
    for (let x = 0; x < VOXELS; x += 1) {
      for (let z = 0; z < VOXELS; z += 1) {
        for (let y = 0; y < VOXELS; y += 1) {
          if (Math.hypot(x - 3.5, y - 3.5, z - 3.5) > 4.2) continue;
          const sunny = y > 4 && speckle(tx * 8 + x + y, ty * 8 + z) > 0.45;
          put(x, y + 3 + lift, z, sunny ? color.leavesSunny : color.leaves);
        }
      }
    }
  },
  water: (spot) => {
    for (let x = 0; x < VOXELS; x += 1) {
      for (let z = 0; z < VOXELS; z += 1) {
        spot.put(x, -1, z, null);
        const ripple = speckle(Math.floor((spot.tx * 8 + x) / 3), spot.ty * 8 + z) < 0.07;
        spot.put(x, -2, z, ripple ? color.ripple : color.water);
      }
    }
  },
  house: (spot) => {
    grass(spot);
    const { put, map, tx, ty } = spot;
    for (let y = 0; y <= WALL_TOP; y += 1) for (let x = 0; x < VOXELS; x += 1) for (let z = 0; z < VOXELS; z += 1) put(x, y, z, color.plaster);
    const below = map.tileAt(tx, ty + 1);
    if (below === 'door') {
      // The door itself, at the back of the doorway.
      for (let y = 0; y < 8; y += 1) for (let x = 1; x < LAST; x += 1) put(x, y, LAST, color.wood);
      put(5, 4, LAST, color.doorknob);
    } else if (!isBuilding(below)) {
      for (let y = 3; y <= 7; y += 1) {
        for (let x = 1; x <= 6; x += 1) {
          const frame = x === 1 || x === 6 || y === 3 || y === 7;
          put(x, y, LAST, frame ? color.wood : color.glass);
        }
      }
    }
  },
  door: (spot) => {
    floor(spot, color.doormat, color.doormatDark, 0.5); // the doormat
    for (let y = DOOR_TOP + 1; y <= WALL_TOP; y += 1) {
      for (let x = 0; x < VOXELS; x += 1) for (let z = 0; z < VOXELS; z += 1) spot.put(x, y, z, color.plaster);
    }
  },
  fence: (spot) => {
    grass(spot);
    for (const x of [1, 6]) for (let y = 0; y < 5; y += 1) spot.put(x, y, 4, color.fencePost);
    for (let x = 0; x < VOXELS; x += 1) for (const y of [1, 3]) spot.put(x, y, 3, color.fenceRail);
  },
  floor: (spot) => floor(spot, color.floor, color.floorDark),
  wall: (spot) => {
    for (let y = -1; y <= WALL_TOP; y += 1) {
      for (let x = 0; x < VOXELS; x += 1) for (let z = 0; z < VOXELS; z += 1) spot.put(x, y, z, y === WALL_TOP ? color.wallTop : color.wall);
    }
  },
};

/** The building on a tile, from its first tile to its last. Buildings are rectangles. */
export function buildingAt(map: GameMap, { x, y }: Point): { left: number; right: number; back: number; front: number } {
  let [left, right, back, front] = [x, x, y, y];
  while (isBuilding(map.tileAt(left - 1, y))) left -= 1;
  while (isBuilding(map.tileAt(right + 1, y))) right += 1;
  while (isBuilding(map.tileAt(x, back - 1))) back -= 1;
  while (isBuilding(map.tileAt(x, front + 1))) front += 1;
  return { left, right, back, front };
}

/** How many blocks above the ground the top of a roof is, over a building this many tiles deep. */
export const roofTop = (depth: number): number => WALL_TOP + 1 + Math.ceil((depth * VOXELS + 2) / 4);

/** A pointed roof over each building, sticking out one block all round. */
function addRoofs(grid: VoxelGrid, map: GameMap): void {
  for (let ty = 0; ty < map.height; ty += 1) {
    for (let tx = 0; tx < map.width; tx += 1) {
      if (!isBuilding(map.tileAt(tx, ty))) continue;
      const { left, right, back, front } = buildingAt(map, { x: tx, y: ty });
      if (tx !== left || ty !== back) continue;
      const x0 = left * VOXELS - 1;
      const x1 = (right + 1) * VOXELS;
      let z0 = back * VOXELS - 1;
      let z1 = (front + 1) * VOXELS;
      for (let y = GROUND + WALL_TOP + 1; z0 <= z1; y += 1, z0 += 2, z1 -= 2) {
        grid.box(x0, y, z0, x1, y, z1, y % 2 === 0 ? color.roof : color.roofLight);
      }
    }
  }
}

export function buildArea(map: GameMap): VoxelGrid {
  const grid = new VoxelGrid(map.width * VOXELS, GROUND + SKY_ROOM, map.height * VOXELS);
  grid.box(0, 0, 0, grid.width - 1, GROUND - 2, grid.depth - 1, color.soil);
  for (let ty = 0; ty < map.height; ty += 1) {
    for (let tx = 0; tx < map.width; tx += 1) {
      const put: Put = (x, y, z, paint) => grid.set(tx * VOXELS + x, GROUND + y, ty * VOXELS + z, paint);
      BUILD[map.tileAt(tx, ty)!]({ put, map, tx, ty });
    }
  }
  addRoofs(grid, map);
  return grid;
}
