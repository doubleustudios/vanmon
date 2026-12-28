// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { watchFinger } from './finger.ts';

let element: HTMLElement;
const onTap = vi.fn();
const onTurn = vi.fn();
const capture = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  element = document.createElement('div');
  element.setPointerCapture = capture;
  watchFinger(element, { onTap, onTurn });
});
const send = (type: string, clientX: number, clientY: number, pointerId = 1) =>
  element.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId, button: 0, isPrimary: pointerId === 1 }));

describe('watchFinger', () => {
  it('counts a touch that hardly moves as a tap', () => {
    send('pointerdown', 100, 100);
    send('pointermove', 105, 104);
    send('pointerup', 105, 104);
    expect(onTap).toHaveBeenCalledExactlyOnceWith(105, 104);
    expect(onTurn).not.toHaveBeenCalled();
  });

  it('turns with a finger that moves, and does not tap when it lifts', () => {
    send('pointerdown', 100, 100);
    send('pointermove', 150, 100);
    send('pointermove', 140, 100);
    send('pointerup', 100, 100); // back where it began is still not a tap
    expect(onTurn.mock.calls.reduce((sum, [across]) => sum + across, 0)).toBe(40);
    expect(onTap).not.toHaveBeenCalled();
  });

  it('lets another finger tap while a thumb rests on the screen', () => {
    send('pointerdown', 10, 700, 1);
    send('pointerdown', 300, 300, 2);
    send('pointerup', 301, 300, 2);
    expect(onTap).toHaveBeenCalledExactlyOnceWith(301, 300);
  });

  it('does not take a resting thumb for a tap when it lifts later', () => {
    send('pointerdown', 10, 700, 1);
    send('pointerdown', 300, 300, 2);
    send('pointerup', 300, 300, 2);
    send('pointerup', 10, 700, 1);
    expect(onTap).toHaveBeenCalledExactlyOnceWith(300, 300);
  });

  it('hears the later of two fingers, also when the first one lifts just before it', () => {
    send('pointerdown', 10, 700, 1);
    send('pointerdown', 300, 300, 2);
    send('pointerup', 10, 700, 1);
    send('pointerup', 300, 300, 2);
    expect(onTap).toHaveBeenLastCalledWith(300, 300);
  });

  it('can still turn with a thumb that rested through a tap', () => {
    send('pointerdown', 10, 700, 1);
    send('pointerdown', 300, 300, 2);
    send('pointerup', 300, 300, 2);
    send('pointermove', 60, 700, 1);
    expect(onTurn).toHaveBeenCalledExactlyOnceWith(50);
  });

  it('forgets a resting finger that was lifted and nobody said so', () => {
    send('pointerdown', 100, 100, 1);
    send('pointerdown', 200, 200, 2);
    // The first finger of a new touch, so neither of those can still be there.
    send('pointerdown', 300, 300, 1);
    send('pointerup', 200, 200, 2);
    expect(onTap).not.toHaveBeenCalled();
  });

  it('turns with only one finger at a time', () => {
    send('pointerdown', 100, 100, 1);
    send('pointerdown', 300, 300, 2);
    send('pointermove', 400, 300, 2);
    send('pointermove', 50, 100, 1);
    expect(onTurn.mock.calls).toEqual([[100]]);
    send('pointerup', 50, 100, 1);
    send('pointermove', 420, 300, 2);
    send('pointerup', 420, 300, 2);
    expect(onTurn.mock.calls).toEqual([[100], [20]]);
    expect(onTap).not.toHaveBeenCalled();
  });

  it('starts afresh when a finger was lifted and nobody said so', () => {
    send('pointerdown', 100, 100, 2);
    send('pointermove', 200, 100, 2);
    onTurn.mockClear();
    send('pointerdown', 100, 100, 1);
    send('pointermove', 130, 100, 1);
    expect(onTurn).toHaveBeenCalledExactlyOnceWith(30);
  });

  it('keeps hold of a finger that slides off the edge', () => {
    send('pointerdown', 100, 100, 1);
    expect(capture).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('forgets a finger the iPad takes away', () => {
    send('pointerdown', 100, 100);
    send('pointercancel', 100, 100);
    send('pointerup', 100, 100);
    expect(onTap).not.toHaveBeenCalled();
    send('pointerdown', 10, 10, 2);
    send('pointerup', 10, 10, 2);
    expect(onTap).toHaveBeenCalledOnce();
  });
});
