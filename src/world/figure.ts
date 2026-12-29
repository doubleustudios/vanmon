import { type BufferGeometry, Mesh } from 'three';
import { blockMaterial, toGeometry } from './models.ts';
import { shrinkPicture, voxelizePicture } from './voxelize.ts';

/** Blocks across a figure. More looks closer to the drawing, fewer looks blockier. */
const BLOCKS = 48;
/** The picture is painted this many pixels across before it is counted into blocks. */
const PICTURE = 320;

const ready = new Map<string, Promise<BufferGeometry>>();

/**
 * A creature or trainer in blocks, made from the picture at an address and
 * `height` map tiles tall. Each picture is only turned into blocks once.
 */
export async function loadFigure(url: string, height: number): Promise<Mesh> {
  let shape = ready.get(url);
  if (!shape) {
    shape = shapeFrom(url);
    ready.set(url, shape);
    // So that it can be tried again later, for example once there is a network.
    shape.catch(() => ready.delete(url));
  }
  const figure = new Mesh(await shape, blockMaterial);
  figure.scale.setScalar(height);
  figure.castShadow = true;
  figure.receiveShadow = true;
  return figure;
}

/** One map tile tall, standing on the middle of its base. */
async function shapeFrom(url: string): Promise<BufferGeometry> {
  const cells = shrinkPicture(await pixelsOf(url), PICTURE, BLOCKS);
  const grid = voxelizePicture(cells, BLOCKS);
  const shape = toGeometry(grid);
  shape.computeBoundingBox();
  // Many pictures have some room under the feet.
  shape.translate(-grid.width / 2, -shape.boundingBox!.min.y, -grid.depth / 2);
  shape.scale(1 / BLOCKS, 1 / BLOCKS, 1 / BLOCKS);
  shape.computeBoundingBox();
  return shape;
}

async function pixelsOf(url: string): Promise<Uint8ClampedArray> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = PICTURE;
  canvas.height = PICTURE;
  const paint = canvas.getContext('2d', { willReadFrequently: true })!;
  const fit = PICTURE / Math.max(image.width, image.height);
  const [width, height] = [image.width * fit, image.height * fit];
  paint.drawImage(image, (PICTURE - width) / 2, PICTURE - height, width, height);
  return paint.getImageData(0, 0, PICTURE, PICTURE).data;
}
