import type { MoveType } from './logic/creatures.ts';

/**
 * Every colour, type size, corner and motion time in the game.
 *
 * CSS reads these as custom properties (--color-ink, --font-size-body,
 * --motion-screen-ms). The block world's colours are below. Restyling a game
 * means editing this file and nothing else.
 */
export const theme = {
  colors: {
    /** Text on light panels, and the darkest outlines. */
    ink: '#1d2b3a',
    /** Panels, and text on top of dark or coloured areas. */
    panel: '#fffbea',
    /** The main button on a screen, and the player. */
    primary: '#2468b0',
    /** Start, carry on, correct. */
    go: '#12784f',
    /** Stop, leave. */
    stop: '#b8323e',
    /** Things to collect, progress, and the keyboard-focus ring. */
    highlight: '#ffd84a',
    /** Behind the menus. Light words sit on it, so it stays dark. */
    background: '#1c4a78',
  },
  /**
   * Each creature type's colour (--type-fire in CSS): its buttons, card borders
   * and label. Tests stop a near-copy of another type's colour and keep every
   * creature type readable on a panel (normal is a move type only, never a
   * label there). They cannot judge look-alikes: check a new colour on screen.
   */
  types: {
    normal: '#9e9e9e',
    fire: '#f26b3a',
    water: '#3b8fe0',
    leaf: '#4caf50',
    /** A darker gold than `highlight`. */
    electric: '#c98a00',
    /** Dark enough to tell from electric and fire, the two types rock beats. */
    rock: '#7d6552',
    wind: '#2a9d95',
  } satisfies Record<MoveType, string>,
  font: {
    family: "'Fredoka Variable', ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif",
    /** Pixels when the game is shown at 1280x720. */
    sizes: { small: 24, body: 32, button: 36, title: 104 },
  },
  /** Corner radius of buttons and panels, in pixels. */
  radius: 28,
  motion: {
    /** How long a button takes to press in or spring back. */
    pressMs: 110,
    /** How long a change of screen takes, from start to finish. */
    screenMs: 420,
    /** How long a button that is easy to regret must be held. */
    holdMs: 1500,
    /** One gentle hop of a creature that is waiting. */
    hopMs: 700,
  },
} as const;

export type Theme = typeof theme;

/** The colours of the block world, and of the light that falls on it. */
export const blockColors = {
  sky: '#a9dcf5',
  sunlight: '#fff1d6',
  skylight: '#ffffff',
  groundlight: '#cfe3b0',
  /** The player, seen through whatever they are standing behind. */
  ghost: '#ffffff',
  /** The ring where a tap is leading. */
  marker: '#ffd84a',
  /** Over someone who has something to say. */
  bubble: '#ffffff',
  bubbleDots: '#1d2b3a',

  soil: '#a9764a',
  grass: '#8fd16a',
  grassDark: '#7fc45c',
  path: '#f2d9a0',
  pathDark: '#e6c785',
  meadow: '#5aa83c',
  meadowDark: '#4c9632',
  stem: '#3f8a2a',
  blade: '#5fb540',
  petalPink: '#ff6f91',
  petalYellow: '#ffd84a',
  petalWhite: '#ffffff',
  trunk: '#7a4a23',
  leaves: '#2f7d32',
  leavesSunny: '#43a047',
  water: '#4fa8e8',
  ripple: '#bfe6ff',

  plaster: '#fff3d6',
  wood: '#8a5a2b',
  doorknob: '#ffd84a',
  glass: '#7fd0ff',
  doormat: '#d98f5a',
  doormatDark: '#c97f4c',
  roof: '#c23f38',
  roofLight: '#e0524a',
  fencePost: '#c98f55',
  fenceRail: '#d9a066',
  floor: '#e3f4fb',
  floorDark: '#b9dcea',
  wall: '#3f86c6',
  wallTop: '#9fd6f5',

  kidLegs: '#2f4a7a',
  kidShirt: '#3b8fe0',
  kidSkin: '#ffd9b3',
  kidCap: '#ffc83d',
  kidEyes: '#222222',
  kidCheeks: '#ff8fa3',
} as const;
