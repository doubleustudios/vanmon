import type { Page } from '@playwright/test';
import { words } from '../src/ui/words.ts';
import { beat, expectLooks, hurtEveryone, savedGame, showArea, where } from './game.ts';
import { expect, letPass, named, open, openTitle, pickBuddy, settled, stopTime, test } from './site.ts';

test.use({ viewport: { width: 1024, height: 768 } });

/** The Gold Kid's face, seen from where the game begins, and the same once standing beside him. */
const FACE = [826, 330] as const;
const FACE_BESIDE = [578, 362] as const;
/** The very top of his cap, which is over the tile behind him. */
const HIS_CAP = [826, 283] as const;
/** His speech bubble, with the ground far behind him around it. */
const HIS_BUBBLE = [826, 262] as const;
/** The front door of the house, behind the player. */
const DOOR = [512, 330] as const;

/** Leader Marina's face, seen from the gym's front room. */
const LEADER = [512, 165] as const;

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
  await openTitle(page, site);
  // An iPad only lets a game speak during a tap.
  expect(await spoken(page)).toEqual([]);
  await named(page, words.play).click();
  await pickBuddy(page, 'Sproutle');
  // Gold, once his picture has been turned into blocks.
  await expectLooks(page, [['gold', ...FACE]]);
  await page.mouse.click(...HIS_CAP);

  const talk = page.getByRole('dialog', { name: 'The Gold Kid' });
  await expect(talk).toContainText(/I'm the Gold Kid! ✨ .*let's battle!/);
  expect(await where(page)).toEqual({ map: 'town', x: 11, y: 4 });
  const hello = "Hi! I'm the Gold Kid! Answer my three math questions, then let's battle!";
  expect((await spoken(page)).at(-1)).toBe(hello);
  // Silence during the very first tap, after which it may speak at any time.
  expect((await spoken(page))[0]).toBe(' ');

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
  await named(page, words.okay).click();

  await beat(page, 'gold-kid');
  await page.mouse.click(...FACE_BESIDE);
  await expect(talk).toContainText('Hi again!');
});

test('forgets the trainer when somewhere else is tapped on the way', async ({ page, site }) => {
  await page.clock.install();
  await open(page, site);
  await expectLooks(page, [['gold', ...FACE]]);
  await stopTime(page);
  await page.mouse.click(...FACE);
  // In the middle of the first step, with the view as good as where it was: right in front of him, but not because of him.
  await letPass(page, 20, 20);
  await page.mouse.click(826, 400);
  // The walk takes less than a second.
  await letPass(page, 2000);
  expect((await savedGame(page))!.position).toEqual({ map: 'town', x: 12, y: 5 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('meets the kid in the gym’s doorway, and the leader only once that kid is beaten', async ({ page, site }) => {
  await open(page, site);
  await showArea(page, { map: 'gym', x: 7, y: 8 });
  await expect(page.getByText('Splash Gym')).toBeVisible();
  await settled(page);
  // The Gold Kid stayed at home: he would stand in front of this pool.
  await expectLooks(page, [['water', 812, 195]]);
  await page.mouse.click(...LEADER);
  await expect.poll(async () => (await savedGame(page))!.position).toEqual({ map: 'gym', x: 7, y: 6 });
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.waitForTimeout(1000);
  await page.mouse.click(512, 300);
  await expect(page.getByRole('dialog', { name: 'Splash Kid' })).toContainText('Want to meet Leader Marina?');
  await named(page, words.okay).click();

  await beat(page, 'splash-kid');
  await showArea(page, { map: 'gym', x: 7, y: 8 });
  await settled(page);
  await page.mouse.click(...LEADER);
  await expect(page.getByRole('dialog', { name: 'Leader Marina' })).toContainText('Welcome to the Splash Gym!');
  expect(await where(page)).toEqual({ map: 'gym', x: 7, y: 3 });
});

test.describe('without his picture', () => {
  test.use({ allowedProblems: /picture|ERR_FAILED/, serviceWorkers: 'block' });

  test('the Gold Kid can still be talked to, and is there once the picture arrives', async ({ page, site, problems }) => {
    await page.route('**/gold-kid.svg', (route) => route.abort());
    await open(page, site);
    expect(problems.join()).toContain('No picture of the person at 12, 4');
    await expectLooks(page, [['cream', ...HIS_BUBBLE]]);
    await page.mouse.click(...HIS_BUBBLE);
    await expect(page.getByRole('dialog', { name: 'The Gold Kid' })).toBeVisible();
    await named(page, words.okay).click();
    await page.unroute('**/gold-kid.svg');
    await showArea(page, { map: 'town', x: 7, y: 5 });
    await expectLooks(page, [['gold', ...FACE]]);
  });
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
  await page.getByRole('dialog').getByRole('button', { name: 'Read aloud' }).click();
  expect((await spoken(page)).slice(-2)).toEqual(Array(2).fill('Home sweet home! Everyone feels great!'));
});
