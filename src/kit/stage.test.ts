// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStage } from './stage.ts';

const resize = (width: number, height: number) => {
  Object.assign(window, { innerWidth: width, innerHeight: height });
  window.dispatchEvent(new Event('resize'));
};
beforeEach(() => {
  document.body.replaceChildren();
  resize(1280, 720);
});

describe('createStage', () => {
  it('lays menus out over the whole window, in game units', () => {
    const { ui } = createStage({ width: 1280, height: 720 });
    resize(1024, 768);
    expect(ui.style.width).toBe('1280px');
    expect(ui.style.height).toBe('960px');
    expect(ui.style.transform).toBe('scale(0.8)');
    // kit.css needs it to keep buttons clear of an iPad's clock.
    expect(ui.style.getPropertyValue('--scale')).toBe('0.8');
  });

  it('tells whoever draws the size, now and after every change', () => {
    const stage = createStage({ width: 1280, height: 720 });
    const listener = vi.fn();
    stage.onFit(listener);
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ cssWidth: 1280, cssHeight: 720 }));
    resize(1180, 820);
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ cssWidth: 1180, cssHeight: 820 }));
    expect(stage.fit.cssWidth).toBe(1180);
  });
});
