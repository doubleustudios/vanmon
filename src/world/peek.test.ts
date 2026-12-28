import { expect, it } from 'vitest';
import { PEEK_MS, peekPose } from './peek.ts';

const at = (ms: number) => peekPose(ms)!;

it('comes up, stands still to be looked at, then hops away and is gone', () => {
  expect(at(0)).toEqual({ size: 0, away: 0, up: 0 });
  expect(at(150).size).toBeGreaterThan(0.5);
  for (const ms of [300, 1000, 2900]) expect(at(ms)).toEqual({ size: 1, away: 0, up: 0 });
  expect(at(3030)).toMatchObject({ size: 1 });
  expect(at(3030).up).toBeGreaterThan(0.6);
  expect(at(PEEK_MS - 1).size).toBeLessThan(0.05);
  expect(at(PEEK_MS - 1).away).toBeGreaterThan(2.5);
  expect(peekPose(PEEK_MS)).toBeNull();
});

it('only appears and disappears for someone who asked for less motion', () => {
  for (const ms of [0, 1500, PEEK_MS - 1]) expect(peekPose(ms, true)).toEqual({ size: 1, away: 0, up: 0 });
  expect(peekPose(PEEK_MS, true)).toBeNull();
});
