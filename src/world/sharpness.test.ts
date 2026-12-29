import { describe, expect, it } from 'vitest';
import { createSharpness } from './sharpness.ts';

/** Walks for some seconds on a device that needs so many ms a picture. Answers each sharpness there was, in turn. */
function play(seconds: number, needs: (sharpness: number) => number, sharpness = createSharpness(true)): number[] {
  const seen = [sharpness.now];
  for (let time = 0; time < seconds * 1000; ) {
    const ms = needs(sharpness.now);
    sharpness.drew(ms);
    if (sharpness.now !== seen.at(-1)) seen.push(sharpness.now);
    time += ms;
  }
  return seen;
}

const SMOOTH = 1000 / 60;

describe('sharpness', () => {
  it('stays full on a device that keeps up', () => {
    expect(play(20, () => SMOOTH)).toEqual([2]);
    expect(play(20, () => 1000 / 120)).toEqual([2]);
  });

  it('goes down only as far as it has to', () => {
    expect(play(20, (sharpness) => (sharpness > 1.5 ? 25 : SMOOTH))).toEqual([2, 1.5]);
    expect(play(20, (sharpness) => 8 + sharpness * 8)).toEqual([2, 1.5, 1.25]);
  });

  it('notices a device that only misses some pictures', () => {
    let count = 0;
    // About 45 pictures a second.
    expect(play(20, (sharpness) => (sharpness > 1.5 && (count += 1) % 3 === 0 ? 33.4 : 16.7))).toEqual([2, 1.5]);
  });

  it('does not mind a pause now and then, such as an area being built', () => {
    let count = 0;
    expect(play(30, () => ((count += 1) % 50 < 2 ? 300 : SMOOTH))).toEqual([2]);
    expect(play(30, () => ((count += 1) % 20 === 0 ? 1500 : SMOOTH))).toEqual([2]);
  });

  it('does not mind a device that is busy for one second', () => {
    const sharpness = createSharpness(true);
    for (let spell = 0; spell < 5; spell += 1) {
      expect(play(1.2, () => 25, sharpness)).toEqual([2]);
      expect(play(5, () => SMOOTH, sharpness)).toEqual([2]);
    }
  });

  it('goes down one step for one busy spell', () => {
    const sharpness = createSharpness(true);
    expect(play(5, () => 25, sharpness)).toEqual([2, 1.5]);
    expect(play(20, () => SMOOTH, sharpness)).toEqual([1.5]);
  });

  it('never goes back up, so the picture does not keep changing', () => {
    const sharpness = createSharpness(true);
    play(20, (now) => (now > 1.5 ? 25 : SMOOTH), sharpness);
    expect(play(60, () => SMOOTH, sharpness)).toEqual([1.5]);
    // An iPad that saves power.
    expect(play(60, () => 1000 / 30)).toEqual([2, 1.5, 1.25, 1]);
  });

  it('is the least at once, and stays so, without a graphics card', () => {
    expect(play(20, () => 100, createSharpness(false))).toEqual([0.5]);
    expect(play(20, () => SMOOTH, createSharpness(false))).toEqual([0.5]);
  });

  it('goes down further in an area that is heavier', () => {
    const sharpness = createSharpness(true);
    expect(play(20, (now) => 10 + 6 * now, sharpness)).toEqual([2, 1.5]);
    expect(play(60, (now) => 14 + 7 * now, sharpness)).toEqual([1.5, 1.25, 1]);
  });
});
