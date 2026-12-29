import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { themeToCss, toColorNumber, toColorNumbers } from './kit/theme-css.ts';
import { CREATURE_TYPES } from './logic/creatures.ts';
import { blockColors, theme } from './theme.ts';

const { colors, types } = theme;

describe('the theme', () => {
  it('becomes the custom properties CSS uses', () => {
    const css = themeToCss(theme);
    expect(css['--color-ink']).toBe(colors.ink);
    expect(css['--type-fire']).toBe(types.fire);
    expect(css['--font-size-body']).toBe(`${theme.font.sizes.body}px`);
    expect(css['--font-family']).toBe(theme.font.family);
    expect(css['--radius']).toBe(`${theme.radius}px`);
    expect(css['--motion-screen-ms']).toBe(`${theme.motion.screenMs}ms`);
    expect(css['--motion-press-ms']).toBe(`${theme.motion.pressMs}ms`);
  });

  it('becomes the numbers the block world uses', () => {
    expect(toColorNumber('#ffc53d')).toBe(0xffc53d);
    expect(() => toColorNumber('red')).toThrow();
    expect(toColorNumbers(blockColors).soil).toBe(0xa9764a);
    for (const value of [...Object.values(colors), ...Object.values(types)]) expect(value).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it.each([
    ['ink', 'panel'],
    ['panel', 'primary'],
    ['panel', 'go'],
    ['panel', 'stop'],
    ['panel', 'background'],
    ['highlight', 'background'],
    ['highlight', 'ink'],
    ['panel', 'ink'],
  ] as const)('keeps %s easy to read on %s', (front, back) => {
    expect(contrast(colors[front], colors[back])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the creature type colours', () => {
  it('can be read as a label on a panel', () => {
    // Leaf, the faintest, is 2.68:1 on the old game's cream card; a new type must do as well as 2.6.
    for (const type of CREATURE_TYPES) expect(contrast(types[type], colors.panel), type).toBeGreaterThanOrEqual(2.6);
  });

  it('stay apart from each other and from the highlight', () => {
    // Distance between two colours as points in red-green-blue space (0 to 441). A coarse
    // guard: it catches a near-copy of another type's colour, not every look-alike.
    const rgb = (hex: string) => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
    const distance = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]!));
    const all = Object.entries(types);
    for (const [a, colorA] of all) {
      for (const [b, colorB] of all) {
        if (a < b) expect(distance(colorA, colorB), `${a} and ${b}`).toBeGreaterThanOrEqual(60);
      }
    }
    expect(contrast(types.electric, colors.highlight)).toBeGreaterThanOrEqual(1.8);
    // Rock beats electric and fire, so it must not look like either: clearly darker than both.
    expect(contrast(types.electric, types.rock)).toBeGreaterThanOrEqual(1.5);
    expect(contrast(types.fire, types.rock)).toBeGreaterThanOrEqual(1.5);
  });
});

describe('colours and type sizes', () => {
  const files = globSync('src/{ui,world,kit,logic}/**/*.{ts,css}').filter((file) => !file.endsWith('.test.ts'));
  const patterns: [string, RegExp][] = [
    ['a hex colour', /#[0-9a-f]{3,8}\b/i],
    ['a hex number', /\b0x[0-9a-f]{6,8}\b/i],
    ['a colour function', /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i],
    // In CSS as a value, and in TypeScript in quotes; a constant may be called `white`.
    ['a colour name', /^\s*[\w-]+:[^;{]*\b(white|black|red|green|blue|yellow|orange|purple|pink|gr[ae]y|gold|navy|teal|brown)\b[^;{]*;|['"](white|black|red|green|blue|yellow|orange|purple|pink|gr[ae]y|gold|navy|teal|brown)['"]/i],
    ['a type size', /font-?size['"]?\s*[:=]\s*['"]?[\d.]/i],
    ['a type size in the font shorthand', /\bfont\s*:[^;\n]*\d(px|rem|em|pt)/i],
  ];

  it.each(patterns)('%s is never written outside src/theme.ts', (_name, pattern) => {
    expect(files.length).toBeGreaterThan(15);
    const found = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, index) => (pattern.test(line) ? [`${file}:${index + 1} ${line.trim()}`] : [])),
    );
    expect(found).toEqual([]);
  });
});

function contrast(one: string, two: string): number {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((start) => {
      const part = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [low, high] = [light(one), light(two)].sort((a, b) => a - b) as [number, number];
  return (high + 0.05) / (low + 0.05);
}
