import type { Page } from '@playwright/test';
import { words } from '../src/ui/words.ts';
import { VOXELS } from '../src/world/build-area.ts';
import { carryOn, colorsAt, expectLooks, pause, savedGame, showArea, where } from './game.ts';
import { expect, named, open, settled, test } from './site.ts';

test.use({ viewport: { width: 1024, height: 768 } });

/** The north exit of Home Town, on the path between the trees. */
const EXIT = [645, 197] as const;

/** Places all over the grass in Home Town, where a tap at 720, 420 leads. */
const GRASS = Array.from({ length: 325 }, (_, i) => [640 + (i % 25) * 4, 380 + Math.floor(i / 25) * 4] as const);

/** Home Town as it opens on an iPad: sky, roof, water, the player's cap, and the house's shadow on the sand. */
const expectHomeTown = (page: Page) =>
  expectLooks(page, [['sky', 600, 40], ['roof', 480, 270], ['water', 700, 740], ['gold', 512, 356], ['shadow', 645, 260], ['sand', 720, 260]]);

async function drag(page: Page, across: number): Promise<void> {
  await page.mouse.move(300, 600);
  await page.mouse.down();
  await page.mouse.move(300 + across, 600, { steps: 8 });
  await page.mouse.up();
}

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

test('dragging turns the view the way the finger goes, and a tap still finds its tile', async ({ page, site }) => {
  await open(page, site);
  await drag(page, 150);
  await expectLooks(page, [['roof', 380, 330], ['water', 816, 470], ['gold', 640, 190]]);
  expect(await where(page)).toEqual({ map: 'town', x: 7, y: 5 });
  // The Gold Kid, far away at the back.
  await page.mouse.click(640, 190);
  await expect(page.getByRole('dialog', { name: 'The Gold Kid' })).toBeVisible();
  await named(page, words.okay).click();

  // Another area begins with the view it always has.
  await showArea(page, { map: 'town', x: 7, y: 5 });
  await settled(page);
  await expectHomeTown(page);
});

test('time stands still while paused, but every change still shows', async ({ page, site }) => {
  await open(page, site);
  await page.mouse.click(...EXIT);
  await pause(page);
  const before = await where(page);
  await page.waitForTimeout(500);
  expect(await where(page)).toEqual(before);

  await showArea(page, { map: 'town', x: 7, y: 5 });
  await settled(page);
  await expectHomeTown(page);

  // A tap while paused leads nowhere, then or later.
  await page.mouse.click(...EXIT);
  await carryOn(page);
  await page.waitForTimeout(400);
  expect(await where(page)).toEqual({ map: 'town', x: 7, y: 5 });
  await page.mouse.click(...EXIT);
  await expect.poll(async () => (await where(page)).map).toBe('route');
});

test('everything is drawn again after the iPad took the graphics away', async ({ page, site }) => {
  await open(page, site);
  await expectHomeTown(page);
  // It does so with an app at the back, and gives them back later.
  await page.evaluate(async () => {
    const context = document.querySelector('canvas')!.getContext('webgl2')!;
    const graphics = context.getExtension('WEBGL_lose_context')!;
    graphics.loseContext();
    await new Promise((resolve) => setTimeout(resolve, 100));
    graphics.restoreContext();
  });
  await expectHomeTown(page);
});

test('shadows go along, and are not drawn again when nobody moves', async ({ page, site }) => {
  await page.addInitScript(() => {
    const drawn = { triangles: 0 };
    Object.assign(window, { drawn });
    const draw = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (mode, count, ...rest) {
      drawn.triangles += count / 3;
      draw.call(this, mode, count, ...rest);
    };
  });
  /** How much is drawn for one picture. */
  const triangles = () =>
    page.evaluate(async () => {
      const { drawn } = window as unknown as { drawn: { triangles: number } };
      const picture = () => new Promise((resolve) => requestAnimationFrame(resolve));
      await picture();
      drawn.triangles = 0;
      for (let count = 0; count < 4; count += 1) await picture();
      return drawn.triangles / 4;
    });
  await open(page, site);
  await page.mouse.click(512, 560);
  const walking = await triangles();
  await expect.poll(async () => (await savedGame(page))!.position).toEqual({ map: 'town', x: 7, y: 8 });
  await expectLooks(page, [['shadow', 548, 365]]);
  // About 52,000. Without the land's shadow 40,000, and 74,000 if the land itself were drawn again for it.
  expect(walking).toBeGreaterThan(45_000);
  expect(walking).toBeLessThan(65_000);

  // To the right and then down, so the player has to turn to the camera at the end.
  await showArea(page, { map: 'town', x: 7, y: 5 });
  await settled(page);
  await page.mouse.click(720, 480);
  await expect.poll(async () => (await savedGame(page))!.position).toEqual({ map: 'town', x: 10, y: 7 });
  // About 37,000 without shadows.
  await expect.poll(triangles, { timeout: 5000 }).toBeLessThan(45_000);
});

/** Makes the browser say that this is what draws, whatever really does. */
const drawWith = (page: Page, name: string) =>
  page.addInitScript((program) => {
    const names = 37446; // UNMASKED_RENDERER_WEBGL
    const get = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (what) {
      return what === names ? program : get.call(this, what);
    };
    // A browser without a graphics card would refuse before it is asked for the name.
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: object) {
      return getContext.call(this, kind as 'webgl2', { ...options, failIfMajorPerformanceCaveat: false });
    } as typeof getContext;
    // The picture with the shadows is the only square one.
    const viewport = WebGL2RenderingContext.prototype.viewport;
    WebGL2RenderingContext.prototype.viewport = function (x, y, width, height) {
      if (width === height) Object.assign(window, { shadowSize: width });
      viewport.call(this, x, y, width, height);
    };
    // The land is the only big shape that reaches further than 2 tiles.
    const bufferData = WebGL2RenderingContext.prototype.bufferData as (...all: unknown[]) => void;
    WebGL2RenderingContext.prototype.bufferData = function (this: WebGL2RenderingContext, ...all: unknown[]) {
      const [, numbers] = all;
      if (numbers instanceof Float32Array && numbers.length > 100_000 && numbers.some((at) => at > 2)) Object.assign(window, { land: numbers });
      bufferData.apply(this, all);
    } as typeof WebGL2RenderingContext.prototype.bufferData;
  }, name);

/** Whether edges are smoothed, how many pixels wide the picture with the shadows is, and how far the land's pieces overlap, in blocks. */
const fineness = (page: Page) =>
  page.evaluate((voxels) => {
    const { shadowSize, land } = window as unknown as { shadowSize: number; land: Float32Array };
    const beyond = land.reduce((most, at) => Math.max(most, Math.abs(at * voxels - Math.round(at * voxels))), 0);
    return {
      smooth: document.querySelector('canvas')!.getContext('webgl2')!.getContextAttributes()!.antialias,
      shadows: shadowSize,
      overlap: Number(beyond.toFixed(3)),
    };
  }, VOXELS);

const canvasWidth = (page: Page) => page.evaluate(() => document.querySelector('canvas')!.width);

test('draws far fewer pixels on a device without a graphics card', async ({ page, site }) => {
  await drawWith(page, 'SwiftShader');
  await open(page, site);
  expect(await canvasWidth(page)).toBe(1024 / 2);
  expect(await fineness(page)).toEqual({ smooth: false, shadows: 1024, overlap: 0.05 });
  await expectHomeTown(page);
});

test('no sky shines through the ground between the blocks', async ({ page, site }) => {
  // The wider overlap that drawing without a graphics card needs. GitHub's machines really have none.
  await drawWith(page, 'SwiftShader');
  await open(page, site);
  /** Finds sky in a part of the picture with only sand, grass and wall in it, which are all more red than blue. */
  const skyIn = async (left: number, top: number, width: number, height: number) => {
    const places = Array.from({ length: width * height }, (_, i) => [left + (i % width), top + Math.floor(i / width)] as const);
    const colors = await colorsAt(page, places);
    return places.filter((_, i) => colors[i]![2]! >= colors[i]![0]!);
  };
  // Two views that had dots of sky in them when the overlap was smaller.
  await drag(page, 131);
  await drag(page, 131);
  await page.waitForTimeout(300);
  // The foot of the house's wall.
  expect(await skyIn(440, 495, 60, 30)).toEqual([]);
  await showArea(page, { map: 'route', x: 12, y: 12 });
  await settled(page);
  await drag(page, 137);
  await expectLooks(page, [['sky', 950, 600]]);
  expect(await skyIn(100, 380, 300, 300)).toEqual([]);
});

test.describe('on a sharp screen', () => {
  // Half an iPad's size, so that it is not too much for a machine without a graphics card.
  test.use({ deviceScaleFactor: 2, viewport: { width: 512, height: 384 } });

  test('draws less sharply once walking turns out to be slow', async ({ page, site }) => {
    await drawWith(page, 'Apple GPU');
    await open(page, site);
    const width = () => canvasWidth(page);
    expect(await width()).toBe(2 * 512);
    expect(await fineness(page)).toEqual({ smooth: true, shadows: 2048, overlap: 0.002 });
    // From now on every picture takes at least 40 ms.
    await page.evaluate(() => {
      const draw = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (next) => window.setTimeout(() => draw(next), 40);
    });
    // Standing still says nothing about how smooth walking is.
    // Long enough, and with enough pictures, for it to be judged if it were.
    await page.evaluate(async () => {
      const start = performance.now();
      for (let count = 0; count < 45 || performance.now() - start < 5000; count += 1) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    });
    expect(await width()).toBe(2 * 512);
    let taps = 0;
    await expect
      .poll(async () => {
        await page.mouse.click((taps += 1) % 2 ? 150 : 450, 280);
        return width();
      }, { intervals: [1000], timeout: 40_000 })
      .toBeLessThan(2 * 512);
    await page.setViewportSize({ width: 1024, height: 768 });
    await showArea(page, { map: 'town', x: 7, y: 5 });
    await settled(page);
    await expectHomeTown(page);
  });
});

test('counts the pictures for grown-ups who ask for it', async ({ page, site }) => {
  await open(page, site);
  await expect(page.getByText(/fps/)).toHaveCount(0);
  await page.goto(`${page.url()}?fps`);
  await named(page, words.play).click();
  await expect(page.getByRole('button', { name: /^\d+ fps, slowest \d+, sharpness (1|0\.5)$/ })).toBeVisible();
});

test('a ring shows where a tap leads, and goes away', async ({ page, site }) => {
  await page.clock.install();
  await open(page, site);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await page.mouse.click(720, 420);
  await page.clock.runFor(100);
  const yellow = async () => (await colorsAt(page, GRASS)).filter(([r, g, b]) => r! > 200 && g! > 180 && b! < 110).length;
  expect(await yellow()).toBeGreaterThan(5);
  await page.clock.runFor(500);
  expect(await yellow()).toBe(0);
});

test('the player shows through the house when behind it', async ({ page, site }) => {
  await open(page, site);
  await showArea(page, { map: 'town', x: 6, y: 1 });
  await settled(page);
  await expectLooks(page, [['ghost', 512, 262], ['ghost', 498, 280], ['roof', 460, 262]]);
});

test('every area can be drawn, and the gym’s sign can be read from behind too', async ({ page, site }) => {
  await open(page, site);
  const show = async (map: string, x: number, y: number) => {
    await showArea(page, { map, x, y });
    await expect.poll(() => where(page)).toEqual({ map, x, y });
    await settled(page);
  };
  await show('route', 12, 16);
  await expectLooks(page, [['green', 673, 175], ['sand', 420, 330], ['gold', 512, 480]]);
  await show('pond', 4, 7);
  await expectLooks(page, [['water', 900, 260], ['green', 500, 560], ['gold', 512, 356]]);
  await show('gym', 7, 8);
  await expectLooks(page, [['water', 270, 385], ['ice', 673, 525], ['gold', 512, 375]]);
  await show('valley', 13, 13);
  await expectLooks(page, [['cream', 680, 290], ['roof', 760, 380], ['water', 300, 420]]);
  await drag(page, 520);
  await expectLooks(page, [['cream', 355, 245], ['roof', 280, 340], ['water', 700, 410]]);
});

test('finds an exit that is half behind a tree, but not one that was only nearly tapped', async ({ page, site }) => {
  await open(page, site);
  await showArea(page, { map: 'pond', x: 4, y: 7 });
  await settled(page);
  await page.mouse.click(235, 440);
  await expect.poll(async () => (await where(page)).map).toBe('route');

  // The sky below the south exit of the route.
  await settled(page);
  await showArea(page, { map: 'route', x: 12, y: 13 });
  await settled(page);
  await page.mouse.click(520, 740);
  await expect.poll(() => where(page)).toEqual({ map: 'route', x: 12, y: 16 });
  await page.waitForTimeout(300);
  expect((await where(page)).map).toBe('route');
});

test.describe('without 3D drawing', () => {
  // The browser complains about the missing 3D, as it should.
  test.use({ allowedProblems: /WebGL/ });

  for (const answer of ['nothing', 'an error']) test(`says so in words when the browser answers with ${answer}`, async ({ page, site }) => {
    await page.addInitScript((fails) => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        if (!kind.startsWith('webgl')) return getContext.call(this, kind as '2d', ...(rest as []));
        if (fails) throw new Error('WebGL is blocked');
        return null;
      } as typeof getContext;
    }, answer === 'an error');
    await page.goto(site.url('my-game'));
    await expect(page.getByText(words.noWorld)).toBeVisible();
    const box = (await page.locator('.panel').boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - 512)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - 384)).toBeLessThan(2);
  });
});
