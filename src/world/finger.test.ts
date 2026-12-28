// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { watchFinger } from './finger.ts';

let element: HTMLElement;
const onTap = vi.fn();
const onTurn = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  element = document.createElement('div');
  element.setPointerCapture = () => undefined;
  watchFinger(element, { onTap, onTurn });
});
const send = (type: string, clientX: number, clientY: number, pointerId = 1) =>
  element.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId, button: 0 }));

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

  it('follows only the first finger', () => {
    send('pointerdown', 100, 100, 1);
    send('pointerdown', 300, 300, 2);
    send('pointermove', 400, 300, 2);
    send('pointerup', 400, 300, 2);
    expect(onTap).not.toHaveBeenCalled();
    expect(onTurn).not.toHaveBeenCalled();
    send('pointerup', 100, 100, 1);
    expect(onTap).toHaveBeenCalledOnce();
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
