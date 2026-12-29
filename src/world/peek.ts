import { Group, type Scene, Vector3 } from 'three';
import { prefersReducedMotion } from '../kit/motion.ts';
import type { Point } from '../logic/map.ts';
import { loadFigure } from './figure.ts';

/** How tall wild creatures stand, in map tiles. */
const CREATURE_SIZE = 1.4;
/** How far they lean back, so their face is seen from the camera above. */
const LEAN = 0.4;

const RISE_MS = 300;
const LOOK_MS = 2600;
const HOPS = 3;
const HOP_MS = 260;
const HOP_LENGTH = 0.9;
const HOP_HEIGHT = 0.7;
/** From the first ear above the grass until it has gone. */
export const PEEK_MS = RISE_MS + LOOK_MS + HOPS * HOP_MS;

export interface PeekPose {
  /** From 0, out of sight in the grass, to 1, all of it to be seen. */
  size: number;
  /** How far it has hopped away, in tiles. */
  away: number;
  /** How high above the ground it is, in tiles. */
  up: number;
}

/** Where a creature is, so long after it began to peek. Null when it has gone. */
export function peekPose(ms: number, still = false): PeekPose | null {
  if (ms >= PEEK_MS) return null;
  if (still) return { size: 1, away: 0, up: 0 };
  if (ms < RISE_MS) return { size: Math.sin((ms / RISE_MS) * (Math.PI / 2)), away: 0, up: 0 };
  const hops = (ms - RISE_MS - LOOK_MS) / HOP_MS;
  if (hops <= 0) return { size: 1, away: 0, up: 0 };
  return {
    // It sinks into the grass in the last hop.
    size: Math.min(1, HOPS - hops),
    away: hops * HOP_LENGTH,
    up: Math.sin((hops % 1) * Math.PI) * HOP_HEIGHT,
  };
}

export interface Peek {
  /**
   * A creature peeks out on a tile, looks around, and hops away from `from`.
   * Resolves when it has gone, however long its picture takes: a late one
   * joins in, and without one there is nothing to see.
   */
  show(tile: Point, from: Point, picture: string): Promise<void>;
  /** Takes it away at once. */
  clear(): void;
  move(ms: number, around: number): void;
}

export function createPeek(scene: Scene): Peek {
  let shown: { body: Group; start: Vector3; away: Vector3; ms: number; gone: () => void } | null = null;

  const clear = () => {
    shown?.body.removeFromParent();
    shown?.gone();
    shown = null;
  };

  return {
    show(tile, from, picture) {
      clear();
      const body = new Group();
      const start = new Vector3(tile.x + 0.5, 0, tile.y + 0.5);
      const away = new Vector3(tile.x - from.x, 0, tile.y - from.y).normalize();
      loadFigure(picture, CREATURE_SIZE).then(
        (figure) => {
          figure.rotation.x = -LEAN;
          body.add(figure);
        },
        (error: unknown) => console.error(`No picture of the wild creature at ${tile.x}, ${tile.y}:`, error),
      );
      scene.add(body);
      return new Promise((gone) => {
        shown = { body, start, away, ms: 0, gone };
      });
    },
    clear,
    move(ms, around) {
      if (!shown) return;
      const { body, start, away } = shown;
      const pose = peekPose(shown.ms, prefersReducedMotion());
      if (!pose) return clear();
      shown.ms += ms;
      body.scale.setScalar(Math.max(0.001, pose.size));
      body.position.copy(start).addScaledVector(away, pose.away);
      body.position.y = pose.up;
      body.rotation.y = around;
    },
  };
}
