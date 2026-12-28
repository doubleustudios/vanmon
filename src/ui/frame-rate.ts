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

/** Call it at every picture with the time in ms. It answers once a second, and is null in between. */
export function createFrameCounter(): (at: number) => FrameRate | null {
  let start: number | null = null;
  let pictures = 0;
  let slowest = Infinity;
  return (at) => {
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
}

/** Shows the frame rate at the top. Tapping it forgets the slowest second. */
export function showFrameRate(layer: HTMLElement): void {
  let count = createFrameCounter();
  const element = button({ label: '…', kind: 'plain', onPress: () => forget() });
  element.classList.add('frame-rate');
  const label = element.querySelector('span')!;
  const forget = () => {
    count = createFrameCounter();
    label.textContent = '…';
  };
  // While the game is at the back no pictures are drawn, which says nothing about its speed.
  document.addEventListener('visibilitychange', forget);
  // Behind the screens and dialogs of the game.
  layer.prepend(element);
  const next = (at: number) => {
    const rate = count(at);
    if (rate) label.textContent = words.frameRate(rate.now, rate.slowest);
    requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}
