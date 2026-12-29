import { expect, type Page } from '@playwright/test';
import type { Mesh } from 'three';
import type { Kit } from '../src/kit/kit.ts';
import type { Progress } from '../src/logic/progress.ts';
import type { GameState, Position } from '../src/logic/gameState.ts';

/** What src/main.ts lets the browser tests see. */
interface TestWindow {
  __test: {
    kit: Kit<Progress, never>;
    showArea(position: Position): void;
    where(): Position;
    dice: { roll: () => number };
    loadFigure(url: string, height: number): Promise<Mesh>;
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

/** Remembers a trainer as beaten, as winning against them will. */
export const beat = (page: Page, id: string) =>
  page.evaluate(
    (trainer) =>
      (window as unknown as TestWindow).__test.kit.save.update(({ game }) => ({
        game: game && { ...game, npcsBeaten: [...game.npcsBeaten, trainer] },
      })),
    id,
  );

/** Makes every roll of the dice come out the same. */
export const setLuck = (page: Page, luck: number) =>
  page.evaluate((roll) => {
    (window as unknown as TestWindow).__test.dice.roll = () => roll;
  }, luck);

/** Makes a picture into blocks, and measures the figure in map tiles. */
export const figureSize = (page: Page, picture: string) =>
  page.evaluate(async (url) => {
    const { geometry } = await (window as unknown as TestWindow).__test.loadFigure(url, 1);
    const { min, max } = geometry.boundingBox!;
    const { array, count } = geometry.getAttribute('color')!;
    const colors = new Set(Array.from({ length: count }, (_, i) => [0, 1, 2].map((part) => array[i * 3 + part]!.toFixed(2)).join()));
    return { sides: geometry.index!.count / 6, height: max.y - min.y, bottom: min.y, colors: colors.size };
  }, picture);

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
      const { data: colors, width } = context.getImageData(0, 0, canvas.width, canvas.height);
      return spots.map(([x, y]) => [...colors.slice((y * width + x) * 4, (y * width + x) * 4 + 3)]);
    },
    [picture, places] as const,
  );
}

type Rgb = [red: number, green: number, blue: number];
/** What a place on the screen can look like. */
const LOOKS = {
  sky: ([r, , b]: Rgb) => b > 220 && b > r + 40,
  roof: ([r, g, b]: Rgb) => r > 160 && g < 110 && b < 110,
  water: ([r, , b]: Rgb) => b > 170 && b > r * 1.4,
  gold: ([r, g, b]: Rgb) => r > 180 && g > 140 && b < 110,
  green: ([r, g, b]: Rgb) => g > r + 30 && g > b + 40,
  sand: ([r, g, b]: Rgb) => r > 225 && g > 190 && b > 120 && b < 200,
  /** Sand out of the sun. */
  shadow: ([r, g, b]: Rgb) => r > 150 && r < 215 && r > b + 30 && r > g,
  /** Something pale seen through the roof. */
  ghost: ([r, g, b]: Rgb) => r > 200 && g > 120 && g < 200 && b > 120,
  cream: ([r, g, b]: Rgb) => r > 240 && g > 235 && b > 200,
  /** The red and yellow of Torch Guy. */
  flame: ([r, g, b]: Rgb) => r > 170 && b < 100 && r > g,
  ice: ([r, g, b]: Rgb) => r > 120 && b > 210 && b > r + 30 && g > 180,
};
type Look = keyof typeof LOOKS;

/** Waits until each place on the screen looks as it should. */
export async function expectLooks(page: Page, places: readonly (readonly [look: Look, x: number, y: number])[]): Promise<void> {
  await expect
    .poll(async () => {
      const colors = (await colorsAt(page, places.map(([, x, y]) => [x, y] as const))) as Rgb[];
      return places.flatMap(([look, x, y], i) => (LOOKS[look](colors[i]!) ? [] : [`${look} at ${x}, ${y}: ${colors[i]!.join(' ')}`]));
    })
    .toEqual([]);
}
