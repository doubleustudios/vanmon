import { Group, type Mesh, type Scene } from 'three';
import { prefersReducedMotion } from '../kit/motion.ts';
import type { Point } from '../logic/map.ts';
import { buildBubble } from './bubble.ts';
import { loadFigure } from './figure.ts';
import { toModel } from './models.ts';

/** How tall trainers stand, in map tiles. */
const PERSON_SIZE = 1.6;
/** How far they lean back, so their face is seen from the camera above. */
const LEAN = 0.4;
const BUBBLE_SIZE = 0.55;
/** How long a bubble takes to float up and down again. */
const FLOAT_MS = 1200;

/** Someone standing in an area. */
export interface Person {
  tile: Point;
  /** The address of their picture. */
  picture: string;
}

export interface People {
  /** Everything about them that can be tapped. */
  readonly groups: readonly Group[];
  /** Puts these people in place of the ones before. Each appears when their picture has arrived. */
  show(people: readonly Person[]): void;
  /** Whose body or bubble this is part of. */
  tileOf(part: { parent: unknown }): Point | undefined;
  /** Floats the bubbles, and turns everyone towards a camera that has gone `around` so far. */
  move(ms: number, around: number): void;
}

export function createPeople(scene: Scene): People {
  let shown: { tile: Point; group: Group; bubble: Mesh }[] = [];
  let floatMs = 0;

  return {
    get groups() {
      return shown.map(({ group }) => group);
    },
    show(people) {
      for (const { group, bubble } of shown) {
        group.removeFromParent();
        // Figures share their shape with the next one like them, so it stays.
        bubble.geometry.dispose();
      }
      shown = people.map(({ tile, picture }) => {
        const group = new Group();
        group.position.set(tile.x + 0.5, 0, tile.y + 0.5);
        const bubble = toModel(buildBubble(), BUBBLE_SIZE);
        bubble.position.y = PERSON_SIZE + 0.1;
        bubble.castShadow = false;
        group.add(bubble);
        scene.add(group);
        loadFigure(picture, PERSON_SIZE).then(
          (figure) => {
            figure.rotation.x = -LEAN;
            group.add(figure);
          },
          // Their bubble is there, so they can still be talked to.
          (error: unknown) => console.error(`No picture of the person at ${tile.x}, ${tile.y}:`, error),
        );
        return { tile, group, bubble };
      });
    },
    tileOf: (part) => shown.find(({ group }) => group === part.parent)?.tile,
    move(ms, around) {
      floatMs = (floatMs + ms) % FLOAT_MS;
      const lift = prefersReducedMotion() ? 0 : Math.sin((floatMs / FLOAT_MS) * Math.PI * 2) * 0.06;
      for (const { group, bubble } of shown) {
        bubble.position.y = PERSON_SIZE + 0.1 + lift;
        group.rotation.y = around;
      }
    },
  };
}
