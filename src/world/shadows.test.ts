import { BoxGeometry, Group, Mesh, Scene } from 'three';
import { expect, it } from 'vitest';
import { watchShadows } from './shadows.ts';

const block = () => Object.assign(new Mesh(new BoxGeometry()), { castShadow: true });

it('notices everything that changes a shadow, once', () => {
  const scene = new Scene();
  const group = new Group();
  scene.add(group);
  const moved = watchShadows(scene);
  const tree = block();
  const changes: Record<string, () => void> = {
    'it comes': () => group.add(tree),
    'it moves': () => tree.position.setX(1),
    'it turns with its group': () => group.rotateY(0.1),
    'it grows': () => tree.scale.setScalar(2),
    'it becomes something else': () => (tree.geometry = new BoxGeometry(2, 2, 2)),
    'it hides': () => (group.visible = false),
    'it shows again': () => (group.visible = true),
    'it goes': () => tree.removeFromParent(),
  };
  for (const [what, change] of Object.entries(changes)) {
    change();
    expect(moved(), what).toBe(true);
    expect(moved(), `after ${what}`).toBe(false);
  }
});

it('leaves out what has no shadow', () => {
  const scene = new Scene();
  const ring = new Mesh(new BoxGeometry());
  const moved = watchShadows(scene);
  scene.add(ring);
  expect(moved()).toBe(false);
});
