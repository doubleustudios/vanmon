// A number for grown-ups: how smoothly the game runs on this device.
// It shows when the address ends in ?fps.

import { button } from '../kit/parts.ts';
import { words } from './words.ts';

export interface FrameRate {
  /** Pictures shown in the last second. */
  now: number;
  /** The slowest second since the counting began. */
  slowest: number;
}

export interface FrameCounter {
  /** Call it at every picture with the time in ms. It answers once a second, and is null in between. */
  count(at: number): FrameRate | null;
  /** Call it instead at a picture that should not count. The second it is in does not count either. */
  skip(): null;
}

export function createFrameCounter(): FrameCounter {
  let start: number | null = null;
  let pictures = 0;
  let slowest = Infinity;
  const count = (at: number) => {
    if (start === null) {
      start = at;
      return null;
    }
    pictures += 1;
    if (at - start < 1000) return null;
    const now = Math.round((pictures * 1000) / (at - start));
    slowest = Math.min(slowest, now);
    start = at;
    pictures = 0;
    return { now, slowest };
  };
  return {
    count,
    skip: () => {
      start = null;
      pictures = 0;
      return null;
    },
  };
}

/**
 * Shows the frame rate at the top. Tapping it forgets the slowest second.
 * It only counts while `counts` says so, because building an area is a pause
 * behind a fade, and says nothing about how smoothly anyone walks.
 */
export function showFrameRate(layer: HTMLElement, options: { counts: () => boolean; sharpness: () => number }): void {
  let counter = createFrameCounter();
  const element = button({ label: '…', kind: 'plain', onPress: () => forget() });
  element.classList.add('frame-rate');
  const label = element.querySelector('span')!;
  const forget = () => {
    counter = createFrameCounter();
    label.textContent = '…';
  };
  // While the game is at the back no pictures are drawn, which says nothing about its speed.
  document.addEventListener('visibilitychange', forget);
  // Behind the screens and dialogs of the game.
  layer.prepend(element);
  const next = (at: number) => {
    const rate = options.counts() ? counter.count(at) : counter.skip();
    if (rate) label.textContent = words.frameRate(rate.now, rate.slowest, options.sharpness());
    requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}
