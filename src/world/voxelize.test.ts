import { describe, expect, it } from 'vitest';
import { shrinkPicture, voxelizePicture } from './voxelize.ts';

const BODY = 0xffd21a;
const EYE = 0x222222;

/** A filled circle with a dark eye in the middle; everything else see-through. */
function disc(n: number): (number | null)[] {
  const c = (n - 1) / 2;
  return Array.from({ length: n * n }, (_, i) => {
    const d = Math.hypot((i % n) - c, Math.floor(i / n) - c);
    return d < 1.5 ? EYE : d <= c ? BODY : null;
  });
}

describe('voxelizePicture', () => {
  const n = 17;
  const g = voxelizePicture(disc(n), n);
  const column = (x: number, y: number) => Array.from({ length: g.depth }, (_, z) => g.get(x, y, z)).filter((c) => c !== null);

  it('leaves see-through parts empty and is fatter in the middle than at the edge', () => {
    expect(column(0, 0)).toHaveLength(0);
    expect(column(8, 0).length).toBeGreaterThan(0);
    expect(column(8, 8).length).toBeGreaterThan(column(8, 0).length);
  });

  it('puts the face on the front only', () => {
    const middle = column(8, 8);
    expect(middle[middle.length - 1]).toBe(EYE);
    expect(middle[0]).toBe(BODY);
  });

  it('keeps the middle flat, so eyes and mouths are not bent out of shape', () => {
    const big = 33;
    const model = voxelizePicture(disc(big), big);
    const front = (x: number) => Math.max(...Array.from({ length: model.depth }, (_, z) => (model.get(x, 16, z) === null ? -1 : z)));
    for (let x = 4; x <= 28; x += 1) expect(front(x)).toBe(front(16));
  });

  it('keeps edge markings on the back', () => {
    // A square with a dark left edge, like an ear tip or an outline.
    const m = 11;
    const cells = Array.from({ length: m * m }, (_, i) => (i % m === 0 ? EYE : BODY));
    const model = voxelizePicture(cells, m);
    const backOf = (x: number) => Array.from({ length: model.depth }, (_, z) => model.get(x, 5, z)).find((c) => c !== null);
    expect(backOf(0)).toBe(EYE);
    expect(backOf(1)).toBe(BODY);
    expect(backOf(10)).toBe(BODY);
  });

  it('stands the picture the right way up', () => {
    const top: (number | null)[] = Array(9).fill(null);
    top[1] = BODY; // top row, middle
    const small = voxelizePicture(top, 3);
    const filled = (y: number) => Array.from({ length: small.depth }, (_, z) => small.get(1, y, z)).some((c) => c !== null);
    expect(filled(2)).toBe(true);
    expect(filled(0)).toBe(false);
  });
});

describe('shrinkPicture', () => {
  const solid = (...colors: number[]) => new Uint8ClampedArray(colors.flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255, 255]));

  it('keeps every part of the picture in its place', () => {
    const [a, b, c, d] = [0xff0000, 0x00ff00, 0x0000ff, 0xffffff];
    expect(shrinkPicture(solid(a, a, b, b, a, a, b, b, c, c, d, d, c, c, d, d), 4, 2)).toEqual([a, b, c, d]);
  });

  it('counts nearly equal colours together', () => {
    // Three slightly different yellows beat two identical blacks.
    expect(shrinkPicture(solid(0xf0d010, 0xf1d111, 0xf2d212, 0, 0, 0xff0000, 0x00ff00, 0x0000ff, 0xffffff), 3, 1)).toEqual([0xf1d111]);
  });

  it('takes the most common colour in each cell instead of blending', () => {
    // One 2x2 picture shrunk to a single cell: three yellow pixels, one dark.
    const px = [255, 210, 26, 255, 255, 210, 26, 255, 255, 210, 26, 255, 0, 0, 0, 255];
    expect(shrinkPicture(new Uint8ClampedArray(px), 2, 1)).toEqual([BODY]);
  });

  it('is empty where most of the cell is see-through', () => {
    const px = [255, 210, 26, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(shrinkPicture(new Uint8ClampedArray(px), 2, 1)).toEqual([null]);
  });
});
