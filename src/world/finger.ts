/** A finger that moves further than this, in CSS pixels, is looking around and not tapping. */
const DRAG_PX = 12;

export interface FingerEvents {
  /** A touch that stayed where it was, at this place in the window. */
  onTap: (x: number, y: number) => void;
  /** A finger dragged this many CSS pixels further to the right. */
  onTurn: (across: number) => void;
}

/**
 * Tells taps from drags. Every finger can tap, so a thumb resting on the edge
 * of an iPad is no bother, and not when it lifts after another finger has
 * tapped. The first one to move turns, until it lifts.
 */
export function watchFinger(element: HTMLElement, { onTap, onTurn }: FingerEvents): void {
  const still = new Map<number, { x: number; y: number }>();
  let turning: { id: number; x: number } | null = null;

  element.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    // The first finger down, so any from before have gone, even if nobody said so.
    if (event.isPrimary) {
      still.clear();
      turning = null;
    }
    still.set(event.pointerId, { x: event.clientX, y: event.clientY });
    // Keeps following a finger that slides over a button or off the edge.
    element.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove', ({ pointerId: id, clientX: x, clientY: y }) => {
    const from = still.get(id);
    if (from && Math.hypot(x - from.x, y - from.y) > DRAG_PX) {
      still.delete(id);
      turning ??= { id, x: from.x };
    }
    if (turning?.id !== id) return;
    onTurn(x - turning.x);
    turning.x = x;
  });
  const lift = (id: number) => {
    if (turning?.id === id) turning = null;
    return still.delete(id);
  };
  element.addEventListener('pointerup', (event) => {
    if (!lift(event.pointerId)) return;
    still.clear();
    onTap(event.clientX, event.clientY);
  });
  element.addEventListener('pointercancel', (event) => lift(event.pointerId));
}
