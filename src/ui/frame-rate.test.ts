import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFrameCounter, showFrameRate } from './frame-rate.ts';

/** Every answer it gives when pictures come so many ms apart. */
const answers = ({ count }: ReturnType<typeof createFrameCounter>, gaps: number[]) => {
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

describe('on the screen', () => {
  let draw: (at: number) => void;
  let counts: boolean;
  let element: HTMLElement;

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (next: typeof draw) => (draw = next));
    const layer = document.createElement('div');
    document.body.append(layer);
    counts = true;
    showFrameRate(layer, { counts: () => counts, sharpness: () => 1.5 });
    element = layer.querySelector('button')!;
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each<[string, () => void]>([
    ['it is tapped', () => element.click()],
    ['the game comes back from behind another app', () => document.dispatchEvent(new Event('visibilitychange'))],
  ])('forgets the slowest second when %s', (_when, act) => {
    draw(0);
    draw(1000);
    expect(element.textContent).toBe('1 fps, slowest 1, sharpness 1.5');
    act();
    draw(60_000);
    draw(60_500);
    draw(61_000);
    expect(element.textContent).toBe('2 fps, slowest 2, sharpness 1.5');
  });

  it('does not count the pause while an area is built, but remembers the slowest second', () => {
    for (const at of [0, 500, 1000, 1100, 1200]) draw(at);
    counts = false;
    draw(1400);
    draw(4000);
    counts = true;
    for (const at of [4100, 4500, 4800, 5100]) draw(at);
    expect(element.textContent).toBe('3 fps, slowest 2, sharpness 1.5');
  });
});
