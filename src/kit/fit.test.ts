import { describe, expect, it } from 'vitest';
import { fitGame } from './fit.ts';

describe('fitGame', () => {
  it('fills a 16:9 window exactly', () => {
    expect(fitGame(1280, 720, 2, 1280, 720)).toEqual({
      cssWidth: 1280,
      cssHeight: 720,
      pixelRatio: 2,
      scale: 1,
      width: 1280,
      height: 720,
    });
  });

  it('gives an iPad, which is less wide, more height to lay menus out in', () => {
    const fit = fitGame(1024, 768, 2, 1280, 720);
    expect(fit.width).toBeCloseTo(1280);
    expect(fit.height).toBeCloseTo(960);
  });

  it.each([
    [1920, 1080, 1],
    [1440, 789, 2],
    [1180, 820, 2],
    [600, 900, 1.5],
    [2000, 400, 1.25],
    [333, 777, 3],
  ])('fills a %ix%i window at ratio %d, with room for a whole 1280x720 menu', (width, height, ratio) => {
    const fit = fitGame(width, height, ratio, 1280, 720);
    expect(fit.width * fit.scale).toBeCloseTo(width);
    expect(fit.height * fit.scale).toBeCloseTo(height);
    expect(fit.width).toBeGreaterThanOrEqual(1279.999);
    expect(fit.height).toBeGreaterThanOrEqual(719.999);
  });

  it('copes with a window that has no size yet', () => {
    const fit = fitGame(0, 0, 0, 1280, 720);
    for (const value of Object.values(fit)) expect(Number.isFinite(value)).toBe(true);
    expect(fit.pixelRatio).toBe(1);
  });
});
