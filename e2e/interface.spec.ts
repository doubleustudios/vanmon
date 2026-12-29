import type { Locator, Page } from '@playwright/test';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { words } from '../src/ui/words.ts';
import { setLuck, showArea } from './game.ts';
import { expect, named, openTitle, settled, test } from './site.ts';

/** Everything wrong with where things are on the screen now. */
const wrongPlaces = (page: Page, smallest: number) =>
  page.evaluate((smallest) => {
    const found: string[] = [];
    const [width, height] = [innerWidth, innerHeight];
    const dialog = document.querySelector('[role=dialog]');
    const describe = (element: Element) =>
      `${element.tagName} "${element.getAttribute('aria-label') ?? element.textContent}"`;
    // Only what can be reached: behind a dialog, overlapping is fine.
    const things = [...(dialog ?? document).querySelectorAll('h1, h2, p, button, img, .place-card')]
      .filter((element) => element.closest('.stage') && element.getClientRects().length > 0)
      .map((element) => ({ element, box: element.getBoundingClientRect() }));
    for (const { element, box } of things) {
      const inside = box.left >= 0 && box.top >= 0 && box.right <= width && box.bottom <= height;
      if (!inside) found.push(`${describe(element)} runs off the edge`);
      if (element.scrollWidth > element.clientWidth + 1) found.push(`${describe(element)} is cut off`);
      if (element.tagName === 'BUTTON' && Math.min(box.width, box.height) < smallest) {
        found.push(`${describe(element)} is too small for a small finger: ${box.width} x ${box.height}`);
      }
    }
    things.forEach((one, index) => {
      for (const two of things.slice(index + 1)) {
        if (one.element.contains(two.element) || two.element.contains(one.element)) continue;
        const across = Math.min(one.box.right, two.box.right) - Math.max(one.box.left, two.box.left);
        const down = Math.min(one.box.bottom, two.box.bottom) - Math.max(one.box.top, two.box.top);
        if (across > 1 && down > 1) found.push(`${describe(one.element)} overlaps ${describe(two.element)}`);
      }
    });
    return found;
  }, smallest);

for (const [name, width, height] of [
  ['an iPad', 1024, 768],
  ['a small wide window', 1024, 576],
  ['a large iPad', 1366, 1024],
] as const) {
  test(`everything fits, and every button is big enough, on ${name}`, async ({ page, site }) => {
    await page.setViewportSize({ width, height });
    // Everything that can be said at once: nothing can be kept.
    await page.addInitScript(() => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if ((window as { full?: boolean }).full) throw new DOMException('full', 'QuotaExceededError');
        setItem.call(this, key, value);
      };
      Object.assign(window, { full: sessionStorage.getItem('full') === '1' });
    });
    const check = async (screen: string) => {
      await settled(page);
      await page.waitForTimeout(300);
      expect(await wrongPlaces(page, 64), screen).toEqual([]);
    };
    await openTitle(page, site);
    await check('the first title');
    await named(page, words.play).click();
    await expect(named(page, 'Zappit')).toBeVisible();
    await check('the buddies');
    await named(page, 'Zappit').click();
    await check('a buddy to say yes to');
    await named(page, words.yes).click();
    await expect(page.getByText('Home Town')).toBeVisible();
    await check('walking');

    await page.evaluate(() => sessionStorage.setItem('full', '1'));
    await openTitle(page, site);
    await expect(page.getByText(words.notKept)).toBeVisible();
    await check('the title of a game that cannot be kept');
    await named(page, words.play).click();
    await expect(page.getByText('Home Town')).toBeVisible();
    await settled(page);
    await showArea(page, { map: 'valley', x: 3, y: 7 });
    await expect(page.getByText('Alien Valley')).toBeVisible();
    await settled(page);
    await setLuck(page, 0.1);
    await page.mouse.click(width * 0.94, height / 2);
    await expect(page.getByRole('status')).toBeVisible();
    await check('a wild creature');

    await showArea(page, { map: 'town', x: 7, y: 5 });
    await expect(page.getByText('Home Town')).toBeVisible();
    await settled(page);
    await page.mouse.click(width / 2, height * 0.43);
    await expect(page.getByRole('dialog')).toBeVisible();
    await check('at home');
  });
}

test('buttons look different when hovered, pressed, focused and disabled, and sliding off cancels', async ({ page, site }) => {
  await openTitle(page, site);
  const play = named(page, words.play);
  const look = (element: Locator) =>
    element.evaluate((button) => {
      const { backgroundColor, transform, outlineStyle, opacity } = getComputedStyle(button);
      return JSON.stringify({ backgroundColor, transform, outlineStyle, opacity });
    });
  const focused = await look(play);
  await play.evaluate((button) => button.blur());
  const normal = await look(play);
  await play.hover();
  await page.waitForTimeout(200);
  const hovered = await look(play);
  await page.mouse.down();
  await page.waitForTimeout(200);
  const pressed = await look(play);
  expect(new Set([focused, normal, hovered, pressed]).size).toBe(4);

  await page.mouse.move(20, 20);
  await page.mouse.up();
  await page.waitForTimeout(600);
  await expect(play).toBeVisible();
  await play.evaluate((button: HTMLButtonElement) => (button.disabled = true));
  expect(await look(play)).not.toBe(normal);
});

test('the menus work with only a keyboard, and a dialog keeps the focus', async ({ page, site }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openTitle(page, site);
  await expect(named(page, words.play)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(named(page, 'Zappit')).toBeVisible();
  await settled(page);
  await named(page, 'Zappit').focus();
  await page.keyboard.press('Space');
  await named(page, words.yes).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Home Town')).toBeVisible();
  await settled(page);

  // Home, with the door behind the player.
  await page.mouse.click(512, 330);
  const dialog = page.getByRole('dialog', { name: words.home });
  await expect(dialog).toBeVisible();
  await expect(named(page, words.okay)).toBeFocused();
  for (let press = 0; press < 5; press += 1) {
    await page.keyboard.press('Tab');
    const outside = await page.evaluate(() => {
      const active = document.activeElement;
      return active !== document.body && !active?.closest('[role=dialog]');
    });
    expect(outside).toBe(false);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('the showcase opens while developing, and neither it nor the test hook is in the built game', async ({ page }) => {
  const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  try {
    await server.listen();
    await page.goto(new URL('showcase.html', server.resolvedUrls!.local[0]).href);
    await expect(page.getByRole('heading', { name: 'Interface parts' })).toBeVisible();
    await named(page, 'Open a dialog').click();
    await expect(page.getByText('The game is paused.', { exact: true })).toBeVisible();
    await named(page, 'Close').click();
    await expect(page.getByText('The game is running.', { exact: true })).toBeVisible();
  } finally {
    await server.close();
  }
  expect(existsSync('dist/index.html')).toBe(true);
  const built = globSync('dist/**/*.{html,js,css}');
  expect(built.filter((file) => file.includes('showcase'))).toEqual([]);
  for (const file of built) {
    const content = readFileSync(file, 'utf8');
    expect(content).not.toContain('Interface parts');
    expect(content).not.toContain('__test');
  }
});
