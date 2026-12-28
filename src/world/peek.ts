import { type Mesh, Vector3, type Scene } from 'three';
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
   * Resolves when it has gone. Rejects when its picture cannot be had.
   */
  show(tile: Point, from: Point, picture: string): Promise<void>;
  /** Takes it away at once. */
  clear(): void;
  move(ms: number, around: number): void;
}

export function createPeek(scene: Scene): Peek {
  let shown: { figure: Mesh; start: Vector3; away: Vector3; ms: number; gone: () => void } | null = null;
  /** Goes up by one each time, so a picture that comes too late is not shown. */
  let latest = 0;

  const clear = () => {
    latest += 1;
    shown?.figure.removeFromParent();
    shown?.gone();
    shown = null;
  };

  return {
    async show(tile, from, picture) {
      clear();
      const mine = latest;
      const figure = await loadFigure(picture, CREATURE_SIZE);
      if (mine !== latest) return;
      figure.rotation.order = 'YXZ';
      figure.rotation.x = -LEAN;
      const start = new Vector3(tile.x + 0.5, 0, tile.y + 0.5);
      const away = new Vector3(tile.x - from.x, 0, tile.y - from.y).normalize();
      await new Promise<void>((gone) => {
        shown = { figure, start, away, ms: 0, gone };
        figure.scale.setScalar(0.001);
        figure.position.copy(start);
        scene.add(figure);
      });
    },
    clear,
    move(ms, around) {
      if (!shown) return;
      shown.ms += ms;
      const pose = peekPose(shown.ms, prefersReducedMotion());
      if (!pose) return clear();
      const { figure, start, away } = shown;
      figure.scale.setScalar(Math.max(0.001, pose.size * CREATURE_SIZE));
      figure.position.copy(start).addScaledVector(away, pose.away);
      figure.position.y = pose.up;
      figure.rotation.y = around;
    },
  };
}
