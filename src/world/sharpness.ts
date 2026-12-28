// Draws a little less sharply on a device that cannot keep up. Smooth walking
// matters more to a child than the finest edges.

/** Pixels drawn for each CSS pixel, from the sharpest down. 2 is as sharp as an iPad. */
const STEPS = [2, 1.5, 1.25, 1] as const;
/** Pictures should not take longer than this: a little over 50 a second. */
const SMOOTH_MS = 1000 / 52;
/** How long to watch before judging. */
const WATCH_MS = 1000;
const FEWEST = 12;
/** The longest waits do not count. Something else caused them, such as an area being built. */
const HICCUPS = 3;
/** Slow this many times in a row is no accident. One busy moment can spoil two. */
const TIMES = 3;

/** An iPad that saves power shows 30 pictures a second, whatever they cost to draw. */
const savesPower = (ms: number) => Math.abs(ms - 1000 / 30) < 1;

export interface Sharpness {
  readonly now: number;
  /** Tells how long a picture took, in ms. Only for pictures that cost about the same, or it cannot judge. */
  drew(ms: number): void;
}

/** It only ever goes down, so the picture does not keep changing, unless that turns out to be of no use. */
export function createSharpness(): Sharpness {
  let step = 0;
  let waits: number[] = [];
  let watched = 0;
  let slow = 0;
  /** Whether 30 a second was all there was at full sharpness, and then also at the least. */
  let steadyAtFull = false;
  let savingPower = false;

  const judge = (ms: number) => {
    savingPower &&= savesPower(ms);
    slow = ms > SMOOTH_MS && !savingPower ? slow + 1 : 0;
    if (slow < TIMES) return;
    slow = 0;
    if (step === 0) steadyAtFull = savesPower(ms);
    if (step < STEPS.length - 1) step += 1;
    else if (steadyAtFull && savesPower(ms)) {
      savingPower = true;
      step = 0;
    }
  };

  return {
    get now() {
      return STEPS[step]!;
    },
    drew(ms) {
      waits.push(ms);
      watched += ms;
      if (watched < WATCH_MS || waits.length < FEWEST) return;
      const usual = waits.sort((a, b) => a - b).slice(0, -HICCUPS);
      waits = [];
      watched = 0;
      judge(usual.reduce((sum, wait) => sum + wait, 0) / usual.length);
    },
  };
}
