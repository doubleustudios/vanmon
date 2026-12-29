import type { Page } from '@playwright/test';
import { theme } from '../src/theme.ts';
import { words } from '../src/ui/words.ts';
import { savedGame, setLuck, showArea, where } from './game.ts';
import { expect, named, open, openTitle, pickBuddy, settled, test } from './site.ts';

test.use({ viewport: { width: 1024, height: 768 } });

test('a damaged save is copied, and a child can start again', async ({ page, site }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('done')) localStorage.setItem('vanmon.save', '{"version":1,"data":{"gam');
    sessionStorage.setItem('done', '1');
  });
  await open(page, site);
  const copies = await page.evaluate(() => JSON.parse(localStorage.getItem('vanmon.save.backup')!));
  expect(copies).toEqual(['{"version":1,"data":{"gam']);
  expect((await savedGame(page))!.party).toHaveLength(1);
});

test.describe('sound', () => {
  /** Notes every sound that starts, and how loud it is. */
  const listen = (page: Page) =>
    page.addInitScript(() => {
      const heard: number[] = [];
      const volumes: GainNode[] = [];
      Object.assign(window, { heard, volumes });
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...values) {
        heard.push(this.buffer!.length);
        return start.apply(this, values);
      };
      const createGain = AudioContext.prototype.createGain;
      AudioContext.prototype.createGain = function () {
        const gain = createGain.call(this);
        volumes.push(gain);
        return gain;
      };
    });
  const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: number[] }).heard.splice(0));
  const volume = (page: Page) =>
    page.evaluate(() => (window as unknown as { volumes: GainNode[] }).volumes[0]!.gain.value);

  test('a tap can be heard, and mute silences everything at once and is kept', async ({ page, site }) => {
    await listen(page);
    await openTitle(page, site);
    await named(page, words.play).click();
    await expect(named(page, 'Zappit')).toBeVisible();
    expect((await heard(page)).length).toBeGreaterThan(0);
    await settled(page);
    await named(page, 'Zappit').click();
    expect((await heard(page)).length).toBeGreaterThan(0);
    await named(page, 'Turn sound off').click();
    expect(await volume(page)).toBe(0);

    await page.reload();
    await expect(named(page, 'Turn sound on')).toBeVisible();
    expect(await volume(page)).toBe(0);
    await heard(page);
    await named(page, words.play).click();
    await expect(named(page, 'Zappit')).toBeVisible();
    expect(await heard(page)).toEqual([]);
  });

  test('a browser without audio plays on', async ({ page, site }) => {
    await page.addInitScript(() => Reflect.deleteProperty(window, 'AudioContext'));
    await open(page, site);
  });
});

test.describe('changing screens', () => {
  /** Notes when the curtain starts and stops moving, and how many screens appear. */
  const watch = (page: Page) =>
    page.evaluate(() => {
      const log = { times: [] as number[], screens: 0 };
      Object.assign(window, { log });
      const curtain = document.querySelector('.curtain')!;
      let moving = false;
      new MutationObserver(() => {
        const now = curtain.classList.contains('is-moving');
        if (now !== moving) log.times.push(performance.now());
        moving = now;
      }).observe(curtain, { attributes: true });
      new MutationObserver((changes) => {
        for (const change of changes) log.screens += change.addedNodes.length;
      }).observe(document.querySelector('.layer')!, { childList: true });
    });
  const log = (page: Page) =>
    page.evaluate(() => (window as unknown as { log: { times: number[]; screens: number } }).log);

  test('fades for the time in the theme, and a double tap starts one change', async ({ page, site }) => {
    // The test moves the time on by itself, so a slow machine does not matter.
    await page.clock.install();
    await openTitle(page, site);
    await page.clock.pauseAt(new Date(Date.now() + 60_000));
    await watch(page);
    await named(page, words.play).dblclick();
    await page.clock.runFor(theme.motion.screenMs - 1);
    expect((await log(page)).times).toHaveLength(1);
    await page.clock.runFor(1);
    expect((await log(page)).times).toHaveLength(2);
    // Long enough for a second change, if there were one.
    await page.clock.runFor(theme.motion.screenMs * 2);
    const { times, screens } = await log(page);
    expect(times).toHaveLength(2);
    expect(screens).toBe(1);
  });

  test('nothing fades or hops for someone who asked for less movement, and all can still be played', async ({ page, site }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openTitle(page, site);
    await watch(page);
    await named(page, words.play).click();
    await pickBuddy(page, 'Sproutle');
    expect((await log(page)).times).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);

    await showArea(page, { map: 'valley', x: 3, y: 7 });
    await setLuck(page, 0.1);
    await page.mouse.click(960, 384);
    await expect(page.getByRole('status')).toBeVisible();
    expect(await where(page)).toEqual({ map: 'valley', x: 7, y: 7 });
    await expect(page.getByRole('status')).toHaveCount(0);
  });
});

test.describe('reading aloud', () => {
  const spoken = (page: Page) =>
    page.evaluate(() => (window as unknown as { spoken: string[] }).spoken.splice(0).join(' | '));

  test('every screen can be read, stopped, and stops when left', async ({ page, site }) => {
    await page.addInitScript(() => {
      const spoken: string[] = [];
      Object.assign(window, { spoken });
      Object.defineProperty(window, 'speechSynthesis', {
        value: {
          speak: (utterance: { text: string }) => spoken.push(utterance.text),
          cancel: () => spoken.push('(stopped)'),
        },
      });
    });
    await openTitle(page, site);
    await named(page, 'Read aloud').click();
    expect(await spoken(page)).toContain('VanMon');
    await named(page, 'Stop reading').click();
    expect(await spoken(page)).toBe('(stopped)');
    await named(page, 'Read aloud').click();
    await named(page, words.play).click();
    await expect(named(page, 'Zappit')).toBeVisible();
    expect(await spoken(page)).toContain('(stopped)');
    await settled(page);

    await named(page, 'Read aloud').click();
    expect(await spoken(page)).toContain(words.pickBuddy);
    await named(page, 'Zappit').click();
    expect(await spoken(page)).toContain('Zappit');
    await named(page, words.yes).click();
    await expect(page.getByText('Home Town')).toBeVisible();
    await settled(page);
    await spoken(page);
    await named(page, /Read aloud|Stop reading/).click();
    await named(page, /Read aloud|Stop reading/).click();
    expect(await spoken(page)).toContain(words.youAreHere('Home Town', 'Zappit'));
  });

  test('the button is hidden without speech, and the game plays', async ({ page, site }) => {
    await page.addInitScript(() => {
      Reflect.deleteProperty(Window.prototype, 'speechSynthesis');
      Reflect.deleteProperty(window, 'speechSynthesis');
      Reflect.deleteProperty(window, 'SpeechSynthesisUtterance');
    });
    await open(page, site);
    await expect(named(page, 'Read aloud')).toHaveCount(0);
  });
});
