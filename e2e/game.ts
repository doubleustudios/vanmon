import type { Page } from '@playwright/test';
import type { Kit } from '../src/kit/kit.ts';
import type { Point } from '../src/logic/map.ts';

/** What src/main.ts lets the browser tests see. */
interface TestWindow {
  __test: {
    kit: Kit<unknown, never>;
    showArea(id: string, at: Point): void;
    where(): Point & { map: string };
  };
}

/** The area and tile the player is on. */
export const where = (page: Page) => page.evaluate(() => (window as unknown as TestWindow).__test.where());

/** Fades to an area, as an exit does. */
export const showArea = (page: Page, id: string, at: Point) =>
  page.evaluate(([area, tile]) => (window as unknown as TestWindow).__test.showArea(area, tile), [id, at] as const);

/** Pauses the game the way a dialog does, until the function it leaves behind is called. */
export const pause = (page: Page) =>
  page.evaluate(() => Object.assign(window, { letGo: (window as unknown as TestWindow).__test.kit.hold.take() }));
export const carryOn = (page: Page) => page.evaluate(() => (window as unknown as { letGo(): void }).letGo());

/** The colours at some places on the screen, each as [red, green, blue]. */
export async function colorsAt(page: Page, places: readonly (readonly [x: number, y: number])[]): Promise<number[][]> {
  const picture = (await page.screenshot({ scale: 'css' })).toString('base64');
  return page.evaluate(
    async ([data, spots]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      return spots.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data.slice(0, 3)]);
    },
    [picture, places] as const,
  );
}
