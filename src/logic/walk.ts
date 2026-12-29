// Walking from tile to tile. Which way to go is findPath's job, in map.ts.

import { findPath, type GameMap, type Point } from './map.ts';

/** How long one tile takes. */
export const STEP_MS = 160;

export interface Walk {
  /** The tile stood on, or being left. */
  at: Point;
  /** The tile being stepped to, or null when standing still. */
  next: Point | null;
  /** How much of the step is done, in milliseconds. */
  doneMs: number;
  /** The tiles after `next`. */
  path: Point[];
  /** One tile in the direction looked at. */
  facing: Point;
}

/** Standing still, looking towards you unless told otherwise. */
export const startWalk = (at: Point, facing: Point = { x: 0, y: 1 }): Walk => ({
  at: { x: at.x, y: at.y },
  next: null,
  doneMs: 0,
  path: [],
  facing,
});

/** Whether there is nowhere left to go. */
export const isStanding = (walk: Walk): boolean => !walk.next && walk.path.length === 0;

/**
 * The tile a tap means. `touched` is what the finger landed on, and `ground` the
 * tile it would have been without anything standing in between. They differ when
 * a tree or a building is in front; an exit or the door of home can still be reached then.
 */
export function tapTarget(map: GameMap, touched: Point, ground: Point): Point {
  const hidden = !map.isWalkable(touched.x, touched.y) && !map.npcAt(touched.x, touched.y);
  const { home } = map.def;
  const isDoor = map.warpAt(ground.x, ground.y) || (home?.x === ground.x && home.y === ground.y);
  return hidden && isDoor ? ground : touched;
}

/** Heads for a tapped tile, or the nearest one that can be walked to. A step under way is finished first. */
export const walkTo = (walk: Walk, map: GameMap, tapped: Point): Walk => ({
  ...walk,
  path: findPath(map, walk.next ?? walk.at, tapped),
});

/** Lets time pass. `arrived` is every tile reached in it, in order. */
export function stepWalk(walk: Walk, ms: number): { walk: Walk; arrived: Point[] } {
  const arrived: Point[] = [];
  let { at, next, doneMs, path, facing } = walk;
  let left = ms;
  while (left > 0) {
    if (!next) {
      const [first, ...rest] = path;
      if (!first) break;
      facing = { x: first.x - at.x, y: first.y - at.y };
      next = first;
      path = rest;
    }
    const used = Math.min(left, STEP_MS - doneMs);
    doneMs += used;
    left -= used;
    if (doneMs >= STEP_MS) {
      at = next;
      next = null;
      doneMs = 0;
      arrived.push(at);
    }
  }
  return { walk: { at, next, doneMs, path, facing }, arrived };
}

/** Where to draw the walker, in tiles. `lift` is 0 on the ground and 1 at the top of a step. */
export function placeOf({ at, next, doneMs }: Walk): Point & { lift: number } {
  if (!next) return { ...at, lift: 0 };
  const part = doneMs / STEP_MS;
  return {
    x: at.x + (next.x - at.x) * part,
    y: at.y + (next.y - at.y) * part,
    lift: Math.sin(part * Math.PI),
  };
}

export type Arrival = { kind: 'exit'; to: string; at: Point } | { kind: 'home' } | { kind: 'tallGrass' };

/** What happens on a tile when someone steps on it. */
export function arrivalAt(map: GameMap, { x, y }: Point): Arrival | null {
  const exit = map.warpAt(x, y);
  if (exit) return { kind: 'exit', to: exit.to, at: { x: exit.toX, y: exit.toY } };
  const { home } = map.def;
  if (home && home.x === x && home.y === y) return { kind: 'home' };
  return map.tileAt(x, y) === 'tallGrass' ? { kind: 'tallGrass' } : null;
}

/** Where a wild creature peeks out: beside the walker, in the grass if it can, and in front rather than behind. */
export function peekSpot(map: GameMap, { at, facing }: Walk): Point {
  const { x, y } = facing;
  const ways = [facing, { x: -y, y: x }, { x: y, y: -x }, { x: -x, y: -y }];
  const open = ways.map((way) => ({ x: at.x + way.x, y: at.y + way.y })).filter((tile) => map.isWalkable(tile.x, tile.y));
  return open.find((tile) => map.tileAt(tile.x, tile.y) === 'tallGrass') ?? open[0] ?? at;
}

/** The angle after turning from one towards another for this long, the short way round. */
export function turnTowards(angle: number, to: number, ms: number): number {
  const turn = Math.atan2(Math.sin(to - angle), Math.cos(to - angle));
  // All the way once nobody can see the difference, or the shadows would be drawn again for ever.
  return Math.abs(turn) < 0.01 ? to : angle + turn * Math.min(1, ms / 60);
}
