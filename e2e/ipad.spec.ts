import type { Page } from '@playwright/test';
import { words } from '../src/ui/words.ts';
import { savedGame, where } from './game.ts';
import { expect, named, openTitle, settled, test } from './site.ts';

const turn = async (page: Page) => {
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: height, height: width });
};
const TURN = 'Please turn your screen sideways to play.';

/** Starts a game with nothing but taps. */
async function start(page: Page): Promise<void> {
  await named(page, words.play).tap();
  await named(page, 'Blastwing').tap();
  await named(page, words.yes).tap();
  await expect(page.getByText('Home Town')).toBeVisible();
  await settled(page);
}

test('can be played with only touch', async ({ page, site }) => {
  await openTitle(page, site);
  await start(page);
  const { width, height } = page.viewportSize()!;
  // To the right of the player, over the grass.
  await page.touchscreen.tap(width * 0.7, height * 0.55);
  await expect.poll(async () => (await savedGame(page))!.position.x).toBeGreaterThan(7);
  await expect(page.locator('canvas')).toHaveCount(1);
  // Or an iPad would scroll and zoom the page when a finger is dragged.
  await expect(page.locator('.stage')).toHaveCSS('touch-action', 'none');
});

test('asks to be turned when held upright, and carries on where it was', async ({ page, site }) => {
  await openTitle(page, site);
  await start(page);
  const { width, height } = page.viewportSize()!;
  await page.touchscreen.tap(width * 0.95, height * 0.55);
  await expect.poll(async () => (await where(page)).x).toBeGreaterThan(7);
  await turn(page);
  await expect(page.getByText(TURN)).toBeVisible();
  const before = await where(page);
  await page.waitForTimeout(400);
  expect(await where(page)).toEqual(before);

  await turn(page);
  await expect(page.getByText(TURN)).toBeHidden();
  await expect.poll(async () => (await where(page)).x).toBeGreaterThan(before.x);
});

test('waits when it is opened upright', async ({ page, site }) => {
  await turn(page);
  await page.goto(site.url('my-game'));
  await expect(page.getByText(TURN)).toBeVisible();
  await turn(page);
  await expect(page.getByText(TURN)).toBeHidden();
  await start(page);
});
