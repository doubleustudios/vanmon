import type { Page } from '@playwright/test';
import { cpSync, globSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gameConfig } from '../src/game.config.ts';
import { words } from '../src/ui/words.ts';
import { expectLooks, where } from './game.ts';
import { expect, named, open, openTitle, test } from './site.ts';

test.use({ viewport: { width: 1024, height: 768 } });

const ready = (page: Page) =>
  page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    // Ready means installed; the files are all kept by then.
    return (await caches.keys()).length;
  });

test('starts with no network after its first run, with everyone in their place', async ({ page, site }) => {
  await open(page, site);
  expect(await ready(page)).toBe(1);

  await site.stop();
  // Only what the game itself has kept is left, as on a plane the next day.
  await (await page.context().newCDPSession(page)).send('Network.clearBrowserCache');
  await openTitle(page, site);
  const pictures = [...globSync('creatures/*', { cwd: 'public' }), ...globSync('trainers/*', { cwd: 'public' })];
  expect(pictures.length).toBeGreaterThanOrEqual(38);
  const missing = await page.evaluate(async (files) => {
    const found = await Promise.all(files.map((file) => fetch(file).then(({ ok }) => ok, () => false)));
    return files.filter((_file, i) => !found[i]);
  }, pictures);
  expect(missing).toEqual([]);
  await named(page, words.play).click();
  await expect(page.getByText('Home Town')).toBeVisible();
  // The Gold Kid, made from his picture.
  await expectLooks(page, [['gold', 826, 330]]);
  await expect(page.locator('body')).toHaveCSS('font-family', /Fredoka/);
  expect(await page.evaluate(() => document.fonts.check('32px "Fredoka Variable"'))).toBe(true);
});

/** A new version: different words, so a differently named script. */
function makeNextVersion(next: string): void {
  cpSync('dist-e2e', next, { recursive: true });
  const [script] = globSync('assets/index-*.js', { cwd: next });
  const renamed = 'assets/index-NEWBUILD.js';
  renameSync(join(next, script!), join(next, renamed));
  for (const file of ['index.html', 'sw.js', renamed]) {
    const path = join(next, file);
    const text = readFileSync(path, 'utf8')
      .replaceAll(script!, renamed)
      .replace(/const VERSION = "\w+"/, 'const VERSION = "next"')
      .replaceAll(words.holdForNew, 'This is the new version!');
    writeFileSync(path, text);
  }
}

test('gets a new version at the next launch, and keeps the game', async ({ page, site }, info) => {
  await open(page, site);
  await ready(page);
  const next = info.outputPath('next');
  makeNextVersion(next);
  site.games.set('my-game', next);

  await page.goto('about:blank');
  await openTitle(page, site);
  await expect(page.getByText('This is the new version!')).toBeVisible();

  // The old files are cleared away, and the new version works offline too.
  // First every picture has to arrive again, while the game is being drawn.
  await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 45_000 }).toEqual([`${gameConfig.id}:next`]);
  await site.stop();
  await page.reload();
  await expect(page.getByText('This is the new version!')).toBeVisible();
  await named(page, words.play).click();
  await expect(page.getByText('Home Town')).toBeVisible();
  expect(await where(page)).toEqual({ map: 'town', x: 7, y: 5 });
});

test('opens the kept version when a new one does not arrive in full', async ({ page, site }, info) => {
  await open(page, site);
  await ready(page);
  const next = info.outputPath('next');
  makeNextVersion(next);
  site.games.set('my-game', next);
  site.stuck = /NEWBUILD/;
  await page.goto('about:blank');
  await openTitle(page, site);
  await expect(named(page, words.holdForNew)).toBeVisible();

  site.unstick();
  await page.goto('about:blank');
  await openTitle(page, site);
  await expect(page.getByText('This is the new version!')).toBeVisible();
});

test('every address is relative, so the game works in any folder', async ({ page, site }) => {
  site.games.set('some-other-name', 'dist');
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await page.goto(site.url('some-other-name'));
  await expect(named(page, words.play)).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  expect(asked.length).toBeGreaterThan(5);
  for (const path of asked) expect(path).toMatch(/^\/some-other-name\//);
  const manifest = await page.request.get(new URL('manifest.webmanifest', page.url()).href);
  for (const { src } of (await manifest.json()).icons) {
    expect((await page.request.get(new URL(src, page.url()).href)).ok()).toBe(true);
  }
});
