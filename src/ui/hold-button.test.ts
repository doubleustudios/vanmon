import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { holdButton } from './hold-button.ts';

const onPress = vi.fn();
let element: HTMLButtonElement;
const send = (name: string, options: MouseEventInit = {}) => element.dispatchEvent(new MouseEvent(name, options));
const key = (name: string, options: KeyboardEventInit) => element.dispatchEvent(new KeyboardEvent(name, options));

beforeEach(() => {
  vi.useFakeTimers();
  onPress.mockClear();
  element = holdButton({ label: 'New game', holdMs: 1000, onPress });
  document.body.replaceChildren(element);
});
afterEach(() => vi.useRealTimers());

it('acts once it has been held long enough, once', () => {
  send('pointerdown');
  expect(element.classList).toContain('is-holding');
  vi.advanceTimersByTime(999);
  expect(onPress).not.toHaveBeenCalled();
  vi.advanceTimersByTime(5000);
  send('pointerup');
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(element.classList).not.toContain('is-holding');
});

it.each(['pointerup', 'pointercancel', 'lostpointercapture', 'blur'])('begins again after %s', (name) => {
  for (let i = 0; i < 3; i += 1) {
    send('pointerdown');
    vi.advanceTimersByTime(800);
    send(name);
  }
  vi.advanceTimersByTime(5000);
  expect(onPress).not.toHaveBeenCalled();
});

it('gives up when the finger slides off', () => {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 50));
  send('pointerdown', { clientX: 10, clientY: 10 });
  send('pointermove', { clientX: 90, clientY: 40 });
  expect(element.classList).toContain('is-holding');
  send('pointermove', { clientX: 90, clientY: 60 });
  vi.advanceTimersByTime(5000);
  expect(onPress).not.toHaveBeenCalled();
});

it('can be held with a key, whose repeats change nothing', () => {
  key('keydown', { key: 'Enter' });
  vi.advanceTimersByTime(600);
  key('keydown', { key: 'Enter', repeat: true });
  vi.advanceTimersByTime(400);
  expect(onPress).toHaveBeenCalledTimes(1);
});

it('does nothing once it has left the screen, and lets a screen reader press it', () => {
  send('pointerdown');
  element.remove();
  vi.advanceTimersByTime(5000);
  expect(onPress).not.toHaveBeenCalled();
  send('click', { detail: 0 });
  expect(onPress).toHaveBeenCalledTimes(1);
});
