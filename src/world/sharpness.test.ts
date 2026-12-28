import { describe, expect, it } from 'vitest';
import { createSharpness } from './sharpness.ts';

/** Draws for some seconds on a device that needs so many ms a picture at each sharpness. */
function play(seconds: number, needs: (sharpness: number) => number, sharpness = createSharpness()): number {
  for (let time = 0; time < seconds * 1000; ) {
    const ms = needs(sharpness.now);
    sharpness.drew(ms);
    time += ms;
  }
  return sharpness.now;
}

describe('sharpness', () => {
  it('stays full on a device that keeps up', () => {
    expect(play(20, () => 1000 / 60)).toBe(2);
  });

  it('goes down only as far as it has to', () => {
    expect(play(20, (sharpness) => (sharpness > 1.5 ? 25 : 1000 / 60))).toBe(1.5);
    expect(play(20, (sharpness) => 8 + sharpness * 8)).toBe(1.25);
  });

  it('notices a device that only misses some pictures', () => {
    let count = 0;
    // About 45 pictures a second.
    expect(play(20, (sharpness) => (sharpness > 1.5 && (count += 1) % 3 === 0 ? 33.4 : 16.7))).toBe(1.5);
  });

  it('does not mind a pause now and then, such as an area being built', () => {
    let count = 0;
    expect(play(30, () => ((count += 1) % 50 < 2 ? 300 : 16.7))).toBe(2);
  });

  it('goes back to full, for good, when less does not help, as on an iPad that saves power', () => {
    const sharpness = createSharpness();
    expect(play(20, () => 1000 / 30, sharpness)).toBe(2);
    expect(play(20, () => 1000 / 30, sharpness)).toBe(2);
  });

  it('stays at the least when that helps but is still slow', () => {
    expect(play(60, (sharpness) => sharpness * 40)).toBe(1);
  });
});
