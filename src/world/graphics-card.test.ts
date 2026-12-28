import { afterEach, expect, it, vi } from 'vitest';
import { hasGraphicsCard } from './graphics-card.ts';

afterEach(() => vi.restoreAllMocks());

const loseContext = vi.fn();
function browserThatDrawsWith(name: string | null, tells = true) {
  const graphics = {
    getExtension: (extension: string) =>
      extension === 'WEBGL_lose_context' ? { loseContext } : tells ? { UNMASKED_RENDERER_WEBGL: 1 } : null,
    getParameter: () => name,
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue((name === null ? null : graphics) as never);
}

it.each([
  ['Apple GPU', true],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Pro, Unspecified Version)', true],
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', false],
  ['llvmpipe (LLVM 20.1.2, 256 bits)', false],
])('knows whether %s is a graphics card', (name, answer) => {
  browserThatDrawsWith(name);
  expect(hasGraphicsCard()).toBe(answer);
});

it('believes a browser that refuses, and one that does not tell the name', () => {
  browserThatDrawsWith(null);
  expect(hasGraphicsCard()).toBe(false);
  browserThatDrawsWith('', false);
  expect(hasGraphicsCard()).toBe(true);
});

it('gives back what it opened to find out', () => {
  loseContext.mockClear();
  browserThatDrawsWith('Apple GPU');
  hasGraphicsCard();
  expect(loseContext).toHaveBeenCalledOnce();
});
