import { afterEach, expect, it, vi } from 'vitest';
import { createFrameCounter, showFrameRate } from './frame-rate.ts';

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

afterEach(() => vi.unstubAllGlobals());

it.each<[string, (element: HTMLElement) => void]>([
  ['it is tapped', (element) => element.click()],
  ['the game comes back from behind another app', () => document.dispatchEvent(new Event('visibilitychange'))],
])('forgets the slowest second when %s', (_when, act) => {
  let draw: (at: number) => void = () => undefined;
  vi.stubGlobal('requestAnimationFrame', (next: typeof draw) => (draw = next));
  const layer = document.createElement('div');
  document.body.append(layer);
  showFrameRate(layer);
  const element = layer.querySelector('button')!;
  draw(0);
  draw(1000);
  expect(element.textContent).toBe('1 fps, slowest 1');
  act(element);
  draw(60_000);
  draw(60_500);
  draw(61_000);
  expect(element.textContent).toBe('2 fps, slowest 2');
});
