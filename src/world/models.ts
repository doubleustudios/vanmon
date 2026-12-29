import { BufferGeometry, Float32BufferAttribute, type Material, Mesh, MeshLambertMaterial } from 'three';
import { meshVoxels, outline, type VoxelGrid } from './grid.ts';

/** Every block is painted with this. Its colour comes from the block itself. */
export const blockMaterial = new MeshLambertMaterial({ vertexColors: true });

/** `fromAbove` leaves out every underside, for what is only ever seen from above. */
export function toGeometry(grid: VoxelGrid, fromAbove = false): BufferGeometry {
  const { positions, normals, colors, indices } = meshVoxels(grid, fromAbove);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Only good for casting a shadow, and much quicker to draw. */
export function toShadowGeometry(grid: VoxelGrid): BufferGeometry {
  const { positions, indices } = outline(grid);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** A model standing on the middle of its base, `height` map tiles tall. */
export function toModel(grid: VoxelGrid, height: number, material: Material = blockMaterial): Mesh<BufferGeometry, Material> {
  const geometry = toGeometry(grid);
  geometry.translate(-grid.width / 2, 0, -grid.depth / 2);
  const scale = height / grid.height;
  geometry.scale(scale, scale, scale);
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
