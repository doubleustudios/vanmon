import { button, type ButtonOptions } from '../kit/parts.ts';

/**
 * A button that only acts after being held for `holdMs`, for things a small
 * child should not start by accident. It fills up while it is held.
 */
export function holdButton({ onPress, holdMs, ...options }: ButtonOptions & { holdMs: number }): HTMLButtonElement {
  // Letting go is what presses an ordinary button. Here it does nothing.
  const element = button({ ...options, onPress: () => undefined });
  element.classList.add('hold-button');
  let timer: number | undefined;

  const stop = () => {
    window.clearTimeout(timer);
    timer = undefined;
    element.classList.remove('is-holding');
  };
  const start = () => {
    if (timer !== undefined || element.disabled) return;
    element.classList.add('is-holding');
    timer = window.setTimeout(() => {
      stop();
      // The screen may have changed under the finger.
      if (element.isConnected) onPress();
    }, holdMs);
  };

  element.addEventListener('pointerdown', (event) => {
    if (event.button === 0) start();
  });
  element.addEventListener('pointermove', (event) => {
    const box = element.getBoundingClientRect();
    const inside =
      event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) stop();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) {
    element.addEventListener(name, stop);
  }
  element.addEventListener('keydown', (event) => {
    if (!event.repeat && (event.key === 'Enter' || event.key === ' ')) start();
  });
  // Screen readers click without a finger or a key, and cannot hold.
  element.addEventListener('click', (event) => {
    if (event.detail === 0) onPress();
  });
  return element;
}
