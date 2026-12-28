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
  await page.addInitScript(() => {
    navigator.storage.persist = () => Promise.resolve(Boolean(Object.assign(window, { askedToKeep: true })));
  });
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
  expect(await page.evaluate(() => (window as { askedToKeep?: boolean }).askedToKeep)).toBe(true);
  // When this copy of the game was made, so that an older copy leaves the save alone.
  const { build } = await page.evaluate(() => JSON.parse(localStorage.getItem('vanmon.save')!));
  expect(build).toBeGreaterThan(Date.now() - 24 * 60 * 60_000);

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

test('is in the new area next time, even when closed during the fade', async ({ page, site }) => {
  await open(page, site);
  await page.mouse.click(645, 197);
  // Closed the moment the exit is reached, while the curtain is still falling.
  await page.waitForFunction(() => {
    if (!document.querySelector('.curtain.is-closed')) return false;
    Object.defineProperty(document, 'hidden', { value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    return true;
  });
  expect((await savedGame(page))!.position).toEqual({ map: 'route', x: 12, y: 16 });
  await openTitle(page, site);
  await named(page, words.play).click();
  await expect(page.getByText('Grassy Route')).toBeVisible();
  expect(await where(page)).toEqual({ map: 'route', x: 12, y: 16 });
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
  await named(page, 'Rock Man').click();
  await named(page, words.yes).dblclick();
  await expect(page.getByText('Home Town')).toBeVisible();
  expect((await savedGame(page))!.party[0]!.speciesId).toBe('rock-man');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vanmon.save.backup')!))).toEqual([old]);
});

test('does not start over a game that began in another tab', async ({ page, context, site }) => {
  await openTitle(page, site);
  const other = await context.newPage();
  await open(other, site);
  await other.mouse.click(700, 420);
  await expect.poll(async () => (await savedGame(other))!.position.x).toBeGreaterThan(7);
  const saved = await savedGame(other);

  // Here it still looked as if nobody had ever played.
  await named(page, words.play).click();
  await expect(page.locator('.place-card img')).toHaveAttribute('src', /\/sproutle\.svg$/);
  expect(await savedGame(page)).toEqual(saved);
});

test('does not start over a game that began in another tab while picking a buddy', async ({ page, context, site }) => {
  await openTitle(page, site);
  await named(page, words.play).click();
  await expect(named(page, 'Zappit')).toBeVisible();
  const other = await context.newPage();
  await open(other, site);
  const saved = await savedGame(other);

  await named(page, 'Zappit').click();
  await named(page, words.yes).click();
  await expect(page.locator('.place-card img')).toHaveAttribute('src', /\/sproutle\.svg$/);
  expect(await savedGame(page)).toEqual(saved);
});

/** Makes every try to save fail, as on an iPad with no room left, until `room` is true. */
const fillUp = () => {
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (!(window as { room?: boolean }).room) throw new DOMException('full', 'QuotaExceededError');
    setItem.call(this, key, value);
  };
};

test('goes on with the saved game when the iPad is full, says so, and saves once it can', async ({ page, site }) => {
  await open(page, site);
  await page.addInitScript(fillUp);
  await page.addInitScript(() => {
    speechSynthesis.speak = ({ text }) => Object.assign(window, { spoken: text });
  });
  await openTitle(page, site);
  await expect(page.getByText(words.notKept)).toBeVisible();
  await named(page, words.play).click();
  await expect(page.getByText('Home Town')).toBeVisible();
  await expect(page.getByText(words.notKept)).toBeVisible();
  await settled(page);
  await named(page, 'Read aloud').click();
  expect(await page.evaluate(() => (window as { spoken?: string }).spoken)).toContain(words.notKept);

  await page.evaluate(() => Object.assign(window, { room: true }));
  await page.mouse.click(700, 420);
  await expect.poll(async () => (await savedGame(page))!.position.x).toBeGreaterThan(7);
  await expect(page.getByText(words.notKept)).toBeHidden();
});

test('leaves the world alone while the title is showing', async ({ page, site }) => {
  await openTitle(page, site);
  await page.mouse.click(700, 700);
  await page.waitForTimeout(600);
  expect(await where(page)).toEqual({ map: 'town', x: 7, y: 5 });
  await expect(page.getByText(words.notKept)).toBeHidden();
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
