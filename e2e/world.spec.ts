import type { Page } from '@playwright/test';
import { words } from '../src/ui/words.ts';
import { carryOn, colorsAt, pause, showArea, where } from './game.ts';
import { expect, open, settled, test } from './site.ts';

test.use({ viewport: { width: 1024, height: 768 } });

/** Places in Home Town as it opens on an iPad: sky, roof, water, sand and the player's cap. */
const SKY = [600, 40] as const;
const ROOF = [480, 270] as const;
const WATER = [700, 740] as const;
const CAP = [512, 356] as const;
/** The north exit, on the path between the trees. */
const EXIT = [645, 197] as const;

const expectHomeTown = async (page: Page) => {
  await expect
    .poll(async () => {
      const [sky, roof, water, cap] = (await colorsAt(page, [SKY, ROOF, WATER, CAP])) as [number, number, number][];
      return {
        sky: sky![2] > sky![0] && sky![2] > 220,
        roof: roof![0] > roof![1] * 2,
        water: water![2] > water![0] * 1.4,
        cap: cap![0] > 200 && cap![2] < 100,
      };
    })
    .toEqual({ sky: true, roof: true, water: true, cap: true });
};

test('opens in Home Town, filling an iPad’s screen', async ({ page, site }) => {
  await open(page, site);
  expect(await page.locator('canvas').boundingBox()).toEqual({ x: 0, y: 0, width: 1024, height: 768 });
  await expectHomeTown(page);
});

test('walks out of the north exit to the Grassy Route, and back', async ({ page, site }) => {
  await open(page, site);
  await page.mouse.click(...EXIT);
  await expect.poll(async () => (await where(page)).map).toBe('route');
  expect(await where(page)).toEqual({ map: 'route', x: 12, y: 16 });
  await settled(page);
  await page.mouse.click(450, 610);
  await expect.poll(() => where(page)).toEqual({ map: 'town', x: 9, y: 1 });
});

test('dragging turns the view and nobody walks', async ({ page, site }) => {
  await open(page, site);
  await page.mouse.move(300, 600);
  await page.mouse.down();
  await page.mouse.move(700, 600, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const [roof] = (await colorsAt(page, [ROOF])) as [number[]];
  expect(roof[0]! > roof[1]! * 2).toBe(false);
  expect(await where(page)).toEqual({ map: 'town', x: 7, y: 5 });
});

test('stands still while paused, but still shows every change', async ({ page, site }) => {
  await open(page, site);
  await page.mouse.click(...EXIT);
  await pause(page);
  const before = await where(page);
  await page.waitForTimeout(500);
  expect(await where(page)).toEqual(before);

  // The iPad takes the graphics away from an app at the back, and gives them back later.
  await page.evaluate(async () => {
    const context = document.querySelector('canvas')!.getContext('webgl2')!;
    const graphics = context.getExtension('WEBGL_lose_context')!;
    graphics.loseContext();
    await new Promise((resolve) => setTimeout(resolve, 100));
    graphics.restoreContext();
  });
  await showArea(page, { map: 'town', x: 7, y: 5 });
  await settled(page);
  await expectHomeTown(page);

  await carryOn(page);
  await page.mouse.click(...EXIT);
  await expect.poll(async () => (await where(page)).map).toBe('route');
});

test('every area can be drawn', async ({ page, site }) => {
  await open(page, site);
  for (const [id, x, y] of [['route', 11, 10], ['pond', 5, 9], ['valley', 13, 9], ['gym', 7, 8]] as const) {
    await showArea(page, { map: id, x, y });
    await expect.poll(() => where(page)).toEqual({ map: id, x, y });
    await settled(page);
    await page.waitForTimeout(100);
    await page.screenshot({ path: `test-results/pictures/${id}.png` });
  }
});

test.describe('without 3D drawing', () => {
  // The browser complains about the missing 3D, as it should.
  test.use({ allowedProblems: /WebGL/ });

  test('says so in words', async ({ page, site }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind.startsWith('webgl') ? null : getContext.call(this, kind as '2d', ...(rest as []));
      } as typeof getContext;
    });
    await page.goto(site.url('my-game'));
    await expect(page.getByText(words.noWorld)).toBeVisible();
  });
});
