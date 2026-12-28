import type { Page } from '@playwright/test';
import type { Kit } from '../src/kit/kit.ts';
import type { Progress } from '../src/logic/progress.ts';
import type { GameState, Position } from '../src/logic/gameState.ts';

/** What src/main.ts lets the browser tests see. */
interface TestWindow {
  __test: {
    kit: Kit<Progress, never>;
    showArea(position: Position): void;
    where(): Position;
  };
}

/** The area and tile the player is on. */
export const where = (page: Page) => page.evaluate(() => (window as unknown as TestWindow).__test.where());

/** Fades to an area, as an exit does. */
export const showArea = (page: Page, position: Position) =>
  page.evaluate((to) => (window as unknown as TestWindow).__test.showArea(to), position);

/** The game kept in the browser, or null. */
export const savedGame = (page: Page): Promise<GameState | null> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('vanmon.save') ?? '{"data":{"game":null}}').data.game);

/** Leaves every creature with 1 HP, as a hard battle would. */
export const hurtEveryone = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as TestWindow).__test.kit.save.update(({ game }) => ({
      game: game && { ...game, party: game.party.map((creature) => ({ ...creature, hp: 1 })) },
    })),
  );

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
