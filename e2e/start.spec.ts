import type { Page } from '@playwright/test';
import { words } from '../src/ui/words.ts';
import { savedGame, where } from './game.ts';
import { expect, named, open, openTitle, pickBuddy, settled, test } from './site.ts';

test.use({ viewport: { width: 1024, height: 768 } });

/** Holds a button down for a while. */
async function hold(page: Page, name: string, ms: number): Promise<void> {
  const box = (await named(page, name).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

test('picks a buddy, and carries on with it in the same place next time', async ({ page, site }) => {
  await openTitle(page, site);
  await expect(named(page, words.holdForNew)).toHaveCount(0);
  await named(page, words.play).click();

  // Changing your mind is fine.
  await expect(named(page, words.yes)).toBeHidden();
  await named(page, 'Emberpup').click();
  await named(page, words.no).click();
  await expect(named(page, words.yes)).toBeHidden();
  expect(await savedGame(page)).toBeNull();
  await pickBuddy(page, 'Zappit');
  expect((await savedGame(page))!.party.map(({ speciesId, level }) => [speciesId, level])).toEqual([['zappit', 5]]);

  // One tap to the right, and wait until the walk is over.
  await page.mouse.click(700, 420);
  await expect.poll(async () => (await savedGame(page))!.position).not.toEqual({ map: 'town', x: 7, y: 5 });
  const place = await where(page);
  expect((await savedGame(page))!.position).toEqual(place);

  await openTitle(page, site);
  await named(page, words.play).click();
  await expect(page.locator('.place-card img')).toHaveAttribute('src', /\/zappit\.svg$/);
  expect(await where(page)).toEqual(place);
});

test('remembers a walk that is cut short by closing the game', async ({ page, site }) => {
  await open(page, site);
  await page.mouse.click(645, 197);
  await expect.poll(async () => (await where(page)).y).toBeLessThan(5);
  // What a browser does when another app comes to the front.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect((await savedGame(page))!.position.y).toBeLessThan(5);
});

test('starts over only after a long press, and keeps a copy of the old game', async ({ page, site }) => {
  await open(page, site);
  const old = await page.evaluate(() => localStorage.getItem('vanmon.save'));
  await openTitle(page, site);
  await hold(page, words.holdForNew, 300);
  await page.waitForTimeout(1600);
  await expect(named(page, words.holdForNew)).toBeVisible();

  await hold(page, words.holdForNew, 1700);
  await expect(page.getByRole('heading', { name: words.pickBuddy })).toBeVisible();
  await settled(page);
  // Nothing is lost before another buddy is picked.
  expect(await page.evaluate(() => localStorage.getItem('vanmon.save'))).toBe(old);
  await pickBuddy(page, 'Rock Man');
  expect((await savedGame(page))!.party[0]!.speciesId).toBe('rock-man');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vanmon.save.backup')!))).toEqual([old]);
});

test('leaves the world alone while the title is showing', async ({ page, site }) => {
  await openTitle(page, site);
  await page.mouse.click(700, 700);
  await page.waitForTimeout(600);
  expect(await where(page)).toEqual({ map: 'town', x: 7, y: 5 });
  await expect(page.getByText(words.notKept)).toHaveCount(0);
});

test('says when the game cannot be kept, and can be played all the same', async ({ page, site }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await openTitle(page, site);
  await expect(page.getByText(words.notKept)).toBeVisible();
  await named(page, words.play).click();
  await pickBuddy(page, 'Puddlefin');
});
