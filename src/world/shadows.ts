import { Mesh, type Scene } from 'three';

/**
 * Says whether anything that casts a shadow has come, gone or moved since the
 * last time it was asked. Drawing the shadows again costs as much as drawing
 * the world, and most of the time nobody moves.
 */
export function watchShadows(scene: Scene): () => boolean {
  let before: number[] = [];
  return () => {
    const now: number[] = [];
    scene.updateMatrixWorld();
    scene.traverseVisible((part) => {
      if (part instanceof Mesh && part.castShadow) now.push(part.geometry.id, ...part.matrixWorld.elements);
    });
    const moved = now.length !== before.length || now.some((value, i) => value !== before[i]);
    before = now;
    return moved;
  };
}
