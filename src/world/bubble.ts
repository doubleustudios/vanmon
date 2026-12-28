import { toColorNumbers } from '../kit/theme-css.ts';
import { blockColors } from '../theme.ts';
import { VoxelGrid } from './grid.ts';

const color = toColorNumbers(blockColors);

/** A speech bubble with three dots, floating over someone who has something to say. */
export function buildBubble(): VoxelGrid {
  const bubble = new VoxelGrid(11, 8, 2);
  bubble.box(1, 2, 0, 9, 7, 1, color.bubble);
  bubble.box(0, 3, 0, 10, 6, 1, color.bubble);
  bubble.box(2, 1, 0, 4, 1, 1, color.bubble); // the point
  bubble.box(2, 0, 0, 2, 0, 1, color.bubble);
  for (const x of [2, 5, 8]) bubble.box(x, 4, 1, x, 5, 1, color.bubbleDots);
  return bubble;
}
