import type { Page } from '@playwright/test';
import { words } from '../src/ui/words.ts';
import { colorsAt, hurtEveryone, savedGame, showArea, where } from './game.ts';
import { expect, named, open, settled, test } from './site.ts';

test.use({ viewport: { width: 1024, height: 768 } });

/** The Gold Kid's face, seen from where the game begins, and the same once standing beside him. */
const FACE = [826, 330] as const;
const FACE_BESIDE = [578, 362] as const;
/** The front door of the house, behind the player. */
const DOOR = [512, 330] as const;

/** What the game asked the browser to read out. */
const spoken = (page: Page) => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    speechSynthesis.speak = (utterance) => spoken.push(utterance.text);
  });
});

test('walks up to a trainer, who says hello out loud', async ({ page, site }) => {
  await open(page, site);
  // Gold, once his picture has been turned into blocks.
  await expect.poll(async () => {
    const [face] = (await colorsAt(page, [FACE])) as [number[]];
    return face[0]! > 150 && face[2]! < 100;
  }).toBe(true);
  await page.mouse.click(...FACE);

  const talk = page.getByRole('dialog', { name: 'The Gold Kid' });
  await expect(talk).toContainText(/I'm the Gold Kid! ✨ .*let's battle!/);
  expect(await where(page)).toEqual({ map: 'town', x: 11, y: 4 });
  const hello = "Hi! I'm the Gold Kid! Answer my three math questions, then let's battle!";
  expect((await spoken(page)).at(-1)).toBe(hello);

  const before = (await spoken(page)).length;
  await talk.getByRole('button', { name: 'Read aloud' }).click();
  expect((await spoken(page)).slice(before)).toEqual([hello]);

  await named(page, words.okay).click();
  await expect(talk).toHaveCount(0);
  // Already beside him: he talks at once. The camera needs a moment to arrive.
  await page.waitForTimeout(1000);
  await page.mouse.click(...FACE_BESIDE);
  await expect(talk).toBeVisible();
  expect(await where(page)).toEqual({ map: 'town', x: 11, y: 4 });
});

test('cannot talk to the gym leader past the kid in the doorway', async ({ page, site }) => {
  await open(page, site);
  await showArea(page, { map: 'gym', x: 7, y: 8 });
  await expect(page.getByText('Splash Gym')).toBeVisible();
  await settled(page);
  await page.mouse.click(512, 165);
  await expect.poll(async () => (await savedGame(page))!.position).toEqual({ map: 'gym', x: 7, y: 6 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('going home makes everyone feel better', async ({ page, site }) => {
  await open(page, site);
  await hurtEveryone(page);
  expect((await savedGame(page))!.party[0]!.hp).toBe(1);
  await page.mouse.click(...DOOR);
  await expect(page.getByRole('dialog', { name: words.home })).toContainText(words.healed);
  const game = (await savedGame(page))!;
  expect(game.party[0]!.hp).toBe(game.party[0]!.maxHp);
  expect(game.position).toEqual({ map: 'town', x: 7, y: 4 });
  expect((await spoken(page)).at(-1)).toBe('Home sweet home! Everyone feels great!');
});
