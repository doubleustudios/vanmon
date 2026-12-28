import { MAPS, START } from './data/maps.ts';
import { gameConfig } from './game.config.ts';
import { createKit } from './kit/kit.ts';
import { keepOffline } from './kit/offline.ts';
import { parseMap } from './logic/map.ts';
import { progressSave } from './logic/progress.ts';
import { sounds } from './sounds.ts';
import { theme } from './theme.ts';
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

world = createWorld(kit.stage);
world.showArea(parseMap(MAPS[START.map]!));
world.placePlayer(START);
// An iPad may have been held upright since before there was a world to pause.
if (kit.hold.held) world.pause();
keepOffline();

// Lets the browser tests in e2e/ look inside. Left out of the real build.
if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
  Object.assign(window, { __test: { kit, world } });
}
