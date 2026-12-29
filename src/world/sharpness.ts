// Draws a little less sharply on a device that cannot keep up. Smooth walking
// matters more to a child than the finest edges.

/** Pixels drawn for each CSS pixel, from the sharpest down. 2 is as sharp as an iPad. */
const STEPS = [2, 1.5, 1.25, 1] as const;
/** Without a graphics card every pixel is slow, and soft edges are better than a game that stutters. */
const WITHOUT_CARD = [0.5] as const;
/** Pictures should not take longer than this: a little over 50 a second. */
const SMOOTH_MS = 1000 / 52;
/** How long to watch before judging. */
const WATCH_MS = 1000;
const FEWEST = 12;
/** The longest waits do not count. Something else caused them, such as an area being built. */
const HICCUPS = 3;
/** Slow this many times in a row is no accident. One busy moment can spoil two. */
const TIMES = 3;

export interface Sharpness {
  readonly now: number;
  /** Tells how long a picture took, in ms. Only for pictures that cost about the same, or it cannot judge. */
  drew(ms: number): void;
}

/**
 * It only ever goes down, so the picture does not keep changing. An iPad that saves
 * power ends at the least: it never shows more than 30 pictures a second, but
 * drawing less saves power too.
 */
export function createSharpness(graphicsCard: boolean): Sharpness {
  const steps = graphicsCard ? STEPS : WITHOUT_CARD;
  let step = 0;
  let waits: number[] = [];
  let watched = 0;
  let slow = 0;

  const judge = (ms: number) => {
    slow = ms > SMOOTH_MS ? slow + 1 : 0;
    if (slow < TIMES || step === steps.length - 1) return;
    slow = 0;
    step += 1;
  };

  return {
    get now() {
      return steps[step]!;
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
