export interface Fit {
  /** Size of the window, in CSS pixels. The canvas fills it. */
  cssWidth: number;
  cssHeight: number;
  /** The screen's own pixels per CSS pixel. */
  pixelRatio: number;
  /** CSS pixels per game unit. */
  scale: number;
  /** Size of the window in game units: at least the size menus are designed for. */
  width: number;
  height: number;
}

/**
 * Fills the window. Game units are as large as they can be with the whole
 * designed size still in view, so a window of another shape has room to spare
 * in one direction and never too little in the other.
 */
export function fitGame(
  windowWidth: number,
  windowHeight: number,
  pixelRatio: number,
  gameWidth: number,
  gameHeight: number,
): Fit {
  // A window can briefly have no size, such as while an iPad app is opening.
  const cssWidth = Math.max(1, windowWidth);
  const cssHeight = Math.max(1, windowHeight);
  const scale = Math.min(cssWidth / gameWidth, cssHeight / gameHeight);
  return {
    cssWidth,
    cssHeight,
    pixelRatio: pixelRatio > 0 ? pixelRatio : 1,
    scale,
    width: cssWidth / scale,
    height: cssHeight / scale,
  };
}
