import { CREATURES } from './data/creatures.ts';
import { MAPS, START } from './data/maps.ts';
import { gameConfig } from './game.config.ts';
import { createKit } from './kit/kit.ts';
import { keepOffline } from './kit/offline.ts';
import { askToKeep } from './kit/storage.ts';
import { createCreature, type SpeciesDef } from './logic/creatures.ts';
import { newGame, type Position } from './logic/gameState.ts';
import { parseMap, type GameMap, type Point } from './logic/map.ts';
import { progressSave } from './logic/progress.ts';
import { pickStarters } from './logic/starters.ts';
import { arrivalAt, startWalk, stepWalk, walkTo, type Walk } from './logic/walk.ts';
import { sounds } from './sounds.ts';
import { theme } from './theme.ts';
import './ui/game.css';
import { noticeScreen } from './ui/notice-screen.ts';
import { starterScreen } from './ui/starter-screen.ts';
import { titleScreen } from './ui/title-screen.ts';
import { walkScreen } from './ui/walk-screen.ts';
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
const { screens, hold, speech, readAloud, save } = kit;

/** The level of the buddy you start with. */
const BUDDY_LEVEL = 5;
const starters = pickStarters(CREATURES);

let map: GameMap;
let walk: Walk;
/** False on the title and buddy screens, where the world is only something to look at. */
let walking = false;

/** Null, with a message on the screen, when this browser cannot draw in 3D. */
function openWorld(): World | null {
  try {
    return createWorld(kit.stage, { onTap: goTo, onFrame: passTime });
  } catch (error) {
    console.error(error);
    screens.show(() => noticeScreen(words.noWorld, readAloud));
    return null;
  }
}

function goTo(tile: Point): void {
  if (!walking || hold.held || screens.changing) return;
  walk = walkTo(walk, map, tile);
  const end = walk.path.at(-1);
  if (end) world!.mark(end);
}

function passTime(ms: number): void {
  if (!walking || screens.changing) return;
  const wasGoing = walk.next !== null;
  const step = stepWalk(walk, ms);
  walk = step.walk;
  world!.showWalk(walk);
  for (const tile of step.arrived) {
    const arrival = arrivalAt(map, tile);
    if (arrival?.kind === 'exit') return showArea({ map: arrival.to, ...arrival.at }, walk.facing);
  }
  if (wasGoing && !walk.next) savePosition(here());
}

/** Puts the player on a tile of an area, looking the way they were going. */
function standIn({ map: id, ...at }: Position, facing?: Point): void {
  map = parseMap(MAPS[id]!);
  walk = startWalk(at, facing);
  world!.showArea(map);
  world!.showWalk(walk);
  world!.lookAtPlayer();
}

/** Remembers where to carry on next time. */
function savePosition(position: Position): void {
  save.update(({ game }) => ({ game: game && { ...game, position } }));
}

const here = (): Position => ({ map: map.def.id, x: walk.at.x, y: walk.at.y });

function showTitle(): void {
  screens.show(() => {
    walking = false;
    standIn(save.data.game?.position ?? START);
    return titleScreen({
      title: gameConfig.title,
      creatures: starters,
      hasGame: save.data.game !== null,
      kept: save.kept,
      holdMs: theme.motion.holdMs,
      readAloud,
      onPlay: () => showArea(save.data.game!.position),
      onNew: showStarters,
    });
  });
}

function showStarters(): void {
  screens.show(() =>
    starterScreen({
      starters,
      readAloud,
      say: speech.speak,
      onBack: showTitle,
      onPick: startGame,
    }),
  );
}

function startGame(buddy: SpeciesDef): void {
  if (screens.changing) return;
  // Someone else's game may be there still.
  save.keepCopy();
  save.update(() => ({ game: newGame(createCreature(buddy, BUDDY_LEVEL)) }));
  void askToKeep();
  showArea(START, undefined, () => speech.speak(words.setOff(buddy.name)));
}

/** Fades to an area. */
function showArea(position: Position, facing?: Point, onShown?: () => void): void {
  const started = screens.show(() => {
    walking = true;
    standIn(position, facing);
    const buddy = CREATURES.species.find(({ id }) => id === save.data.game!.party[0]!.speciesId)!;
    return walkScreen({ buddy, place: map.def, readAloud, onShown });
  });
  // At once, because the game may be closed before the fade is over.
  if (started) savePosition(position);
}

world = openWorld();
if (world) {
  showTitle();
  // An iPad may have been held upright since before there was a world to pause.
  if (hold.held) world.pause();
}
// Closing the game in the middle of a walk. During a fade the next place is saved already.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && walking && !screens.changing) savePosition(here());
});
keepOffline();

// Lets the browser tests in e2e/ look inside. Left out of the real build.
if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
  Object.assign(window, { __test: { kit, showArea, where: here } });
}
