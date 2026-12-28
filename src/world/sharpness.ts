// Draws a little less sharply on a device that cannot keep up. Smooth walking
// matters more to a child than the finest edges.

/** Pixels drawn for each CSS pixel, from the sharpest down. 2 is as sharp as an iPad. */
const STEPS = [2, 1.5, 1.25, 1] as const;
/** Pictures should not take longer than this: a little over 50 a second. */
const SMOOTH_MS = 1000 / 52;
/** How long to watch before deciding. */
const WATCH_MS = 1000;
const FEWEST = 12;
/** The longest waits do not count. Something else caused them, such as an area being built. */
const HICCUPS = 3;

export interface Sharpness {
  readonly now: number;
  /** Tells how long a picture took, in ms. */
  drew(ms: number): void;
}

export function createSharpness(): Sharpness {
  let step = 0;
  let waits: number[] = [];
  let watched = 0;
  /** How long a picture took at full sharpness. */
  let atFirst = 0;
  let settled = false;

  const decide = (ms: number) => {
    if (ms <= SMOOTH_MS) return;
    if (step === 0) atFirst = ms;
    if (step < STEPS.length - 1) {
      step += 1;
      return;
    }
    settled = true;
    // Not the drawing, then: an iPad that saves power shows 30 pictures a second whatever they cost.
    if (ms > atFirst * 0.9) step = 0;
  };

  return {
    get now() {
      return STEPS[step]!;
    },
    drew(ms) {
      if (settled) return;
      waits.push(ms);
      watched += ms;
      if (watched < WATCH_MS || waits.length < FEWEST) return;
      const usual = waits.sort((a, b) => a - b).slice(0, -HICCUPS);
      waits = [];
      watched = 0;
      decide(usual.reduce((sum, wait) => sum + wait, 0) / usual.length);
    },
  };
}
