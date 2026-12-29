import { toColorNumbers } from '../kit/theme-css.ts';
import { blockColors } from '../theme.ts';
import { VoxelGrid } from './grid.ts';

const color = toColorNumbers(blockColors);

/** The player: a kid with a cap, looking towards you. */
export function buildKid(): VoxelGrid {
  const kid = new VoxelGrid(10, 11, 8);
  kid.box(3, 0, 3, 4, 1, 4, color.kidLegs);
  kid.box(5, 0, 3, 6, 1, 4, color.kidLegs);
  kid.box(2, 2, 2, 7, 4, 5, color.kidShirt);
  kid.box(1, 2, 3, 1, 4, 4, color.kidSkin); // arms
  kid.box(8, 2, 3, 8, 4, 4, color.kidSkin);
  kid.box(2, 5, 1, 7, 8, 6, color.kidSkin); // head
  kid.box(2, 9, 1, 7, 10, 6, color.kidCap);
  kid.box(2, 9, 7, 7, 9, 7, color.kidCap); // brim
  for (const x of [3, 6]) kid.set(x, 7, 6, color.kidEyes);
  for (const x of [2, 7]) kid.set(x, 6, 6, color.kidCheeks);
  return kid;
}
