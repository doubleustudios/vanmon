import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { words } from '../src/ui/words.ts';
import { carryOn, expectLooks, figureSize, pause, savedGame, setLuck, showArea, where } from './game.ts';
import { expect, open, settled, test } from './site.ts';

test.use({ viewport: { width: 1024, height: 768 } });

const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

/** Stands at the left end of a long strip of tall grass in the valley, and walks to the right through it. */
async function walkThroughGrass(page: Page, luck: number): Promise<void> {
  await showArea(page, { map: 'valley', x: 3, y: 7 });
  await expect(page.getByText('Alien Valley')).toBeVisible();
  await settled(page);
  await setLuck(page, luck);
  await page.mouse.click(960, 384);
}

test('a wild creature peeks out of the tall grass, says who it is, and hops away', async ({ page, site }) => {
  await open(page, site);
  await walkThroughGrass(page, 0.149);
  const news = page.getByRole('status');
  await expect(news).toContainText(words.wildPeeks('Torch Guy'));
  await expect(news.getByRole('button', { name: 'Read aloud' })).toBeVisible();
  // The first three steps are always free, as in the old game, and the walk ends at the fourth.
  expect(await where(page)).toEqual({ map: 'valley', x: 7, y: 7 });
  const game = (await savedGame(page))!;
  expect(game.book).toEqual({ sproutle: 'caught', 'torch-guy': 'seen' });
  expect(game.position).toEqual({ map: 'valley', x: 7, y: 7 });
  await expectLooks(page, [['flame', 577, 380]]);

  await expect(news).toHaveCount(0);
  await expectLooks(page, [['green', 577, 380]]);
  expect(await where(page)).toEqual({ map: 'valley', x: 7, y: 7 });
});

test('usually nobody is in the grass', async ({ page, site }) => {
  await open(page, site);
  await walkThroughGrass(page, 0.15);
  await expect.poll(async () => (await savedGame(page))!.position.x).toBeGreaterThan(9);
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('waits while the game is paused, and goes after that', async ({ page, site }) => {
  await open(page, site);
  await walkThroughGrass(page, 0.1);
  await expectLooks(page, [['flame', 577, 380]]);
  await pause(page);
  await page.waitForTimeout(4000);
  await expectLooks(page, [['flame', 577, 380]]);
  await expect(page.getByRole('status')).toBeVisible();
  await carryOn(page);
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('walking on is fine: nobody else comes meanwhile, and the next is not long in coming', async ({ page, site }) => {
  await open(page, site);
  await walkThroughGrass(page, 0.1);
  const news = page.getByRole('status');
  await expect(news).toBeVisible();
  await page.mouse.click(300, 384);
  await expect.poll(async () => (await savedGame(page))!.position.x).toBeLessThan(5);
  await expect(news).toHaveCount(1);
  await expect(news).toHaveCount(0);
  // The three free steps were taken while the first one was still there.
  const { x } = await where(page);
  await page.mouse.click(580, 384);
  await expect(news).toBeVisible();
  expect((await where(page)).x - x).toBe(1);
});

test('a creature stays behind when the player leaves', async ({ page, site }) => {
  await open(page, site);
  await walkThroughGrass(page, 0.1);
  await expectLooks(page, [['flame', 577, 380]]);
  // Time stands still, so it cannot have gone by itself.
  await pause(page);
  await showArea(page, { map: 'valley', x: 7, y: 7 });
  await settled(page);
  await expect(page.getByRole('status')).toHaveCount(0);
  await expectLooks(page, [['green', 577, 380]]);
});

test.describe('with a picture that does not come', () => {
  test.use({ allowedProblems: /picture|ERR_/, serviceWorkers: 'block' });

  test('says who it is for as long as always, and the next one comes as always', async ({ page, site }) => {
    site.stuck = /torch-guy/;
    await open(page, site);
    await walkThroughGrass(page, 0.1);
    const news = page.getByRole('status');
    await expect(news).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(news).toBeVisible();
    await expect(news).toHaveCount(0);
    await setLuck(page, 0);
    await page.mouse.click(800, 384);
    await expect(news).toBeVisible();
  });
});

test('every creature and trainer can be made into blocks from its picture', async ({ page, site }) => {
  await open(page, site);
  const creatures = read('src/data/creatures.json').species.map(({ image }: { image: string }) => `creatures/${image}`);
  const trainers = read('src/data/trainers.json').trainers.map(({ image }: { image: string }) => `trainers/${image}`);
  expect([creatures.length, trainers.length]).toEqual([35, 3]);
  for (const picture of [...creatures, ...trainers]) {
    const { sides, height, bottom, colors } = await figureSize(page, picture);
    expect(sides, picture).toBeGreaterThan(1000);
    expect(height, picture).toBeGreaterThan(0.5);
    expect(height, picture).toBeLessThanOrEqual(1);
    expect(bottom, picture).toBe(0);
    expect(colors, picture).toBeGreaterThan(3);
  }
});
