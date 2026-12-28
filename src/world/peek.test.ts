import { BoxGeometry, Mesh, Scene, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { loadFigure } from './figure.ts';
import { createPeek, PEEK_MS, peekPose } from './peek.ts';

vi.mock('./figure.ts');

const at = (ms: number) => peekPose(ms)!;

it('comes up, stands still to be looked at, then hops away and is gone', () => {
  expect(at(0)).toEqual({ size: 0, away: 0, up: 0 });
  expect(at(150).size).toBeGreaterThan(0.5);
  for (const ms of [300, 1000, 2900]) expect(at(ms)).toEqual({ size: 1, away: 0, up: 0 });
  expect(at(3030)).toMatchObject({ size: 1 });
  expect(at(3030).up).toBeGreaterThan(0.6);
  expect(at(PEEK_MS - 1).size).toBeLessThan(0.05);
  expect(at(PEEK_MS - 1).away).toBeGreaterThan(2.5);
  expect(peekPose(PEEK_MS)).toBeNull();
});

it('only appears and disappears for someone who asked for less motion', () => {
  for (const ms of [0, 1500, PEEK_MS - 1]) expect(peekPose(ms, true)).toEqual({ size: 1, away: 0, up: 0 });
  expect(peekPose(PEEK_MS, true)).toBeNull();
});

describe('createPeek', () => {
  const figure = () => new Mesh(new BoxGeometry());
  let scene: Scene;
  let peek: ReturnType<typeof createPeek>;
  let gone: Mock<() => void>;
  /** Where the creature is, and null when there is nothing to see. */
  const seen = () => {
    let place: Vector3 | null = null;
    scene.traverse((part) => {
      if (part instanceof Mesh) place = part.getWorldPosition(new Vector3());
    });
    return place as Vector3 | null;
  };
  /** Lets promises get on with it. */
  const soon = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    vi.stubGlobal('window', {});
    scene = new Scene();
    peek = createPeek(scene);
    gone = vi.fn<() => void>();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('comes out on its tile, turns to the camera, and hops away from the player', async () => {
    vi.mocked(loadFigure).mockResolvedValue(figure());
    void peek.show({ x: 5, y: 3 }, { x: 4, y: 3 }, 'torch-guy.svg').then(gone);
    await soon();
    peek.move(100, 0.7);
    peek.move(900, 0.7);
    expect(scene.children[0]!.scale.y).toBeCloseTo(0.5);
    peek.move(2000, 0.7);
    expect(seen()).toEqual(new Vector3(5.5, 0, 3.5));
    expect(scene.children[0]!.rotation.y).toBe(0.7);
    peek.move(0, 0);
    expect(seen()!.x).toBeGreaterThan(5.8);
    expect(seen()!.y).toBeGreaterThan(0.5);
    expect(seen()!.z).toBe(3.5);
    await soon();
    expect(gone).not.toHaveBeenCalled();
    peek.move(PEEK_MS, 0);
    peek.move(0, 0);
    await soon();
    expect(gone).toHaveBeenCalled();
    expect(scene.children).toEqual([]);
  });

  it('ends on time when its picture never comes', async () => {
    vi.mocked(loadFigure).mockReturnValue(new Promise(() => undefined));
    void peek.show({ x: 5, y: 3 }, { x: 4, y: 3 }, 'torch-guy.svg').then(gone);
    peek.move(PEEK_MS, 0);
    peek.move(0, 0);
    await soon();
    expect(gone).toHaveBeenCalled();
  });

  it('says so when its picture cannot be had, and still ends on time', async () => {
    const complain = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(loadFigure).mockRejectedValue(new Error('no network'));
    void peek.show({ x: 5, y: 3 }, { x: 4, y: 3 }, 'torch-guy.svg').then(gone);
    await soon();
    expect(complain).toHaveBeenCalled();
    expect(gone).not.toHaveBeenCalled();
    peek.move(PEEK_MS, 0);
    peek.move(0, 0);
    await soon();
    expect(gone).toHaveBeenCalled();
    complain.mockRestore();
  });

  it('goes at once when it is taken away, and a late picture does not bring it back', async () => {
    let arrive = (_: Mesh) => {};
    vi.mocked(loadFigure).mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    void peek.show({ x: 5, y: 3 }, { x: 4, y: 3 }, 'torch-guy.svg').then(gone);
    peek.clear();
    await soon();
    expect(gone).toHaveBeenCalled();
    arrive(figure());
    await soon();
    peek.move(100, 0);
    expect(seen()).toBeNull();
  });
});
