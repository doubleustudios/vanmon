import { test as base, expect, type Page } from '@playwright/test';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { words } from '../src/ui/words.ts';
import { where } from './game.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

/** Serves built games the way GitHub Pages does: each in a folder of one site. */
export class Site {
  private server: Server | undefined;
  private port = 0;
  /** Folder on the site, such as 'my-game', to folder on disk. */
  readonly games = new Map<string, string>();
  /** Files that never arrive, as on a connection that drops. */
  stuck: RegExp | null = null;

  async start(): Promise<void> {
    this.server = createServer((request, response) => {
      const [, game = '', ...rest] = decodeURIComponent(new URL(request.url!, 'http://site').pathname).split('/');
      const folder = this.games.get(game);
      if (this.stuck?.test(request.url!)) return;
      const file = folder && join(folder, normalize(rest.join('/') || 'index.html'));
      if (!file || !existsSync(file) || !statSync(file).isFile()) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, {
        'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
        'cache-control': 'max-age=600',
      });
      response.end(readFileSync(file));
    });
    await new Promise<void>((resolve) => this.server!.listen(this.port, '127.0.0.1', resolve));
    this.port = (this.server.address() as AddressInfo).port;
  }

  /** Lets everything arrive again, and drops what was still waiting. */
  unstick(): void {
    this.stuck = null;
    this.server?.closeAllConnections();
  }

  /** Takes the whole site away, as if there were no network. */
  async stop(): Promise<void> {
    this.server?.closeAllConnections();
    await new Promise((resolve) => (this.server ? this.server.close(resolve) : resolve(undefined)));
    this.server = undefined;
  }

  url(game: string): string {
    return `http://127.0.0.1:${this.port}/${game}/`;
  }
}

export const test = base.extend<{ site: Site; problems: string[]; allowedProblems: RegExp | null }>({
  /** What a test makes the page complain about on purpose. */
  allowedProblems: [null, { option: true }],
  site: async ({}, use) => {
    const site = new Site();
    // The build with the window.__test hook, at an address like GitHub Pages.
    site.games.set('my-game', 'dist-e2e');
    await site.start();
    await use(site);
    await site.stop();
  },
  /** Everything the page complained about. Any test fails if it is not empty. */
  problems: [
    async ({ page, allowedProblems }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(String(error)));
      page.on('response', (response) => {
        if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
      });
      await use(problems);
      expect(problems.filter((problem) => !allowedProblems?.test(problem))).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export const named = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
/** Waits until the screen has finished fading in. */
export const settled = (page: Page) => expect(page.locator('.curtain')).not.toHaveClass(/is-moving/);

/**
 * Stops time in the game, which needs `page.clock.install()` before it is opened. Then
 * only the test moves it on, so nothing depends on how fast the machine is.
 */
export const stopTime = (page: Page) => page.clock.pauseAt(new Date(Date.now() + 60_000));

/** Lets time pass after stopTime, with one picture drawn for each `step`. The game never moves further than 100 ms in one. */
export async function letPass(page: Page, ms: number, step = 100): Promise<void> {
  for (let passed = 0; passed < ms; passed += step) await page.clock.fastForward(step);
}

/** Opens the title screen. */
export async function openTitle(page: Page, site: Site): Promise<void> {
  await page.goto(site.url('my-game'));
  await expect(page.getByRole('heading', { name: 'VanMon' })).toBeVisible();
  await settled(page);
}

/** Picks a buddy, and waits until the player stands in Home Town with them. */
export async function pickBuddy(page: Page, name: string): Promise<void> {
  await named(page, name).click();
  await named(page, words.yes).click();
  await expect(page.getByText('🏠 Home Town')).toBeVisible();
  await settled(page);
}

/** Opens the game and starts for the first time, standing in Home Town. */
export async function open(page: Page, site: Site): Promise<void> {
  await openTitle(page, site);
  await named(page, words.play).click();
  await pickBuddy(page, 'Sproutle');
  expect(await where(page)).toEqual({ map: 'town', x: 7, y: 5 });
}
