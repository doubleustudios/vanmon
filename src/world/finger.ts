/** A finger that moves further than this, in CSS pixels, is looking around and not tapping. */
const DRAG_PX = 12;

export interface FingerEvents {
  /** A touch that stayed where it was, at this place in the window. */
  onTap: (x: number, y: number) => void;
  /** A finger dragged this many CSS pixels further to the right. */
  onTurn: (across: number) => void;
}

/** Tells taps from drags. The first finger is in charge until it lifts. */
export function watchFinger(element: HTMLElement, { onTap, onTurn }: FingerEvents): void {
  let finger: { id: number; startX: number; startY: number; lastX: number; dragging: boolean } | null = null;

  element.addEventListener('pointerdown', (event) => {
    if (finger || event.button !== 0) return;
    finger = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      dragging: false,
    };
    // Keeps following a finger that slides over a button or off the edge.
    element.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove', (event) => {
    if (finger?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - finger.startX, event.clientY - finger.startY) > DRAG_PX) finger.dragging = true;
    if (!finger.dragging) return;
    onTurn(event.clientX - finger.lastX);
    finger.lastX = event.clientX;
  });
  element.addEventListener('pointerup', (event) => {
    if (finger?.id !== event.pointerId) return;
    const { dragging } = finger;
    finger = null;
    if (!dragging) onTap(event.clientX, event.clientY);
  });
  element.addEventListener('pointercancel', (event) => {
    if (finger?.id === event.pointerId) finger = null;
  });
}
