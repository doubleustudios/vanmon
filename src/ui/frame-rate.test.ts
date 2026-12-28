import { expect, it } from 'vitest';
import { createFrameCounter } from './frame-rate.ts';

/** Every answer it gives when pictures come so many ms apart. */
const answers = (count: ReturnType<typeof createFrameCounter>, gaps: number[]) => {
  let at = 5000;
  return [0, ...gaps].flatMap((gap) => count((at += gap)) ?? []);
};
const times = (count: number, gap: number) => Array<number>(count).fill(gap);

it('counts the pictures of each second, and remembers the slowest', () => {
  expect(answers(createFrameCounter(), [...times(50, 20), ...times(25, 40), ...times(100, 10)])).toEqual([
    { now: 50, slowest: 50 },
    { now: 25, slowest: 25 },
    { now: 100, slowest: 25 },
  ]);
});

it('notices one long wait among quick pictures', () => {
  expect(answers(createFrameCounter(), [...times(25, 20), 500])).toEqual([{ now: 26, slowest: 26 }]);
});
