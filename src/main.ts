import { MAPS, START } from './data/maps.ts';
import { gameConfig } from './game.config.ts';
import { createKit } from './kit/kit.ts';
import { keepOffline } from './kit/offline.ts';
import { parseMap, type GameMap, type Point } from './logic/map.ts';
import { progressSave } from './logic/progress.ts';
import { arrivalAt, startWalk, stepWalk, walkTo, type Walk } from './logic/walk.ts';
import { sounds } from './sounds.ts';
import { theme } from './theme.ts';
import './ui/game.css';
import { noticeScreen } from './ui/notice-screen.ts';
import { words } from './ui/words.ts';
import { createWorld, type World } from './world/world.ts';

let world: World | null = null;
const kit = createKit({
  config: gameConfig,
  theme,
  sounds,
  save: progressSave,
  onPause: () => world?.pause(),
  onResume: () => world?.resume(),
});
const { screens, hold } = kit;

let map: GameMap;
let walk: Walk;

/** Null, with a message on the screen, when this browser cannot draw in 3D. */
function openWorld(): World | null {
  try {
    return createWorld(kit.stage, { onTap: goTo, onFrame: passTime });
  } catch (error) {
    console.error(error);
    screens.show(() => noticeScreen(words.noWorld, kit.readAloud));
    return null;
  }
}

function goTo(tile: Point): void {
  if (hold.held || screens.changing) return;
  walk = walkTo(walk, map, tile);
  const end = walk.path.at(-1);
  if (end) world!.mark(end);
}

function passTime(ms: number): void {
  if (screens.changing) return;
  const step = stepWalk(walk, ms);
  walk = step.walk;
  world!.showWalk(walk);
  for (const tile of step.arrived) {
    const arrival = arrivalAt(map, tile);
    if (arrival?.kind === 'exit') return showArea(arrival.to, arrival.at, walk.facing);
  }
}

/** Fades to an area, with the player on one of its tiles, looking the way they were going. */
function showArea(id: string, at: Point, facing?: Point): void {
  screens.show(() => {
    map = parseMap(MAPS[id]!);
    walk = startWalk(at, facing);
    world!.showArea(map);
    world!.showWalk(walk);
    world!.lookAtPlayer();
    return { element: document.createElement('section') };
  });
}

world = openWorld();
if (world) {
  showArea(START.map, START);
  // An iPad may have been held upright since before there was a world to pause.
  if (hold.held) world.pause();
}
keepOffline();

// Lets the browser tests in e2e/ look inside. Left out of the real build.
if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
  Object.assign(window, { __test: { kit, showArea, where: () => ({ map: map.def.id, x: walk.at.x, y: walk.at.y }) } });
}
