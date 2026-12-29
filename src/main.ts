import { CREATURES } from './data/creatures.ts';
import { AREAS, MAPS, START } from './data/maps.ts';
import { gameConfig } from './game.config.ts';
import { createKit } from './kit/kit.ts';
import { keepOffline } from './kit/offline.ts';
import { text } from './kit/parts.ts';
import { askToKeep } from './kit/storage.ts';
import { createCreature, type SpeciesDef } from './logic/creatures.ts';
import { rollEncounter, speciesForArea } from './logic/encounters.ts';
import { healAll, markSeen, newGame, type Position } from './logic/gameState.ts';
import { isBeside, parseMap, placeNpcs, type GameMap, type NpcSpot, type Point } from './logic/map.ts';
import { progressSave } from './logic/progress.ts';
import { pickStarters } from './logic/starters.ts';
import { trainerGreeting, TRAINERS } from './logic/trainers.ts';
import { arrivalAt, isStanding, peekSpot, startWalk, stepWalk, tapTarget, walkTo, type Walk } from './logic/walk.ts';
import { sounds } from './sounds.ts';
import { theme } from './theme.ts';
import './ui/game.css';
import { noticeScreen } from './ui/notice-screen.ts';
import { creatureUrl, trainerPicture, trainerUrl } from './ui/pictures.ts';
import { showFrameRate } from './ui/frame-rate.ts';
import { starterScreen } from './ui/starter-screen.ts';
import { openTalk } from './ui/talk-dialog.ts';
import { titleScreen } from './ui/title-screen.ts';
import { walkScreen, wildCard, type WalkScreen } from './ui/walk-screen.ts';
import { words } from './ui/words.ts';
import { loadFigure } from './world/figure.ts';
import { hasGraphicsCard } from './world/graphics-card.ts';
import { createWorld, openRenderer } from './world/world.ts';

const kit = createKit({
  config: gameConfig,
  theme,
  sounds,
  save: progressSave,
  // The world is always drawn. passTime sees for itself whether time is standing still.
  onPause: () => undefined,
  onResume: () => undefined,
});
const { screens, dialogs, hold, speech, readAloud, save } = kit;

/** The level of the buddy you start with. */
const BUDDY_LEVEL = 5;
const starters = pickStarters(CREATURES);

let map: GameMap;
let walk: Walk;
/** False on the title and buddy screens, where the world is only something to look at. */
let walking = false;
/** Who the walk is leading to. */
let visiting: NpcSpot | null = null;
/** Steps through tall grass since a wild creature was met. Not saved, so 0 after a reload. */
let stepsSinceWild = 0;
let peeking = false;
let view: WalkScreen | null = null;
/** The luck of the game. The browser tests bring their own. */
const dice = { roll: Math.random };

const speciesById = (id: string): SpeciesDef => CREATURES.species.find((species) => species.id === id)!;

const graphicsCard = hasGraphicsCard();
const renderer = openRenderer(graphicsCard);
const world = renderer && createWorld(renderer, kit.stage, { graphicsCard, onTap: goTo, onFrame: passTime });

/** Says that the game is not being kept, whenever that is so. */
const notKept = text('p', words.notKept, 'not-kept');
const showKept = () => {
  notKept.hidden = save.kept;
};
/** Words to read aloud, and that note with them when it can be seen. */
const withNote = (says: string) => (save.kept ? says : `${says} ${words.notKept}`);

function goTo(touched: Point, ground: Point): void {
  if (!walking || hold.held || screens.changing) return;
  const tile = tapTarget(map, touched, ground);
  visiting = map.npcAt(tile.x, tile.y) ?? null;
  walk = walkTo(walk, map, tile);
  const end = walk.path.at(-1);
  if (end) world!.mark(end);
  if (isStanding(walk)) greet();
}

/** Moves the walk on. Answers whether time is passing at all. */
function passTime(ms: number): boolean {
  if (hold.held) return false;
  if (walking && !screens.changing && !isStanding(walk)) walkOn(ms);
  return true;
}

function walkOn(ms: number): void {
  const step = stepWalk(walk, ms);
  walk = step.walk;
  world!.showWalk(walk);
  for (const tile of step.arrived) {
    const arrival = arrivalAt(map, tile);
    if (arrival?.kind === 'exit') return showArea({ map: arrival.to, ...arrival.at }, walk.facing);
    if (arrival?.kind === 'home') return comeHome(tile);
    if (arrival?.kind === 'tallGrass' && wakesWild(tile)) return;
  }
  if (!isStanding(walk)) return;
  savePosition(here());
  greet();
}

/** Talks to whoever the walk was leading to, once beside them. */
function greet(): void {
  const spot = visiting;
  visiting = null;
  if (!spot || !isBeside(walk.at, spot)) return;
  walk = startWalk(walk.at, { x: spot.x - walk.at.x, y: spot.y - walk.at.y });
  world!.showWalk(walk);
  const trainer = TRAINERS[spot.id]!;
  const beaten = save.data.game!.npcsBeaten.includes(trainer.id);
  openTalk({
    dialogs,
    title: trainer.name,
    says: trainerGreeting(trainer, beaten),
    picture: trainerPicture(trainer),
    readAloud,
    say: speech.speak,
  });
}

/** Whether a step through the grass wakes a wild creature. The walk ends there, to look at it. */
function wakesWild(tile: Point): boolean {
  const area = AREAS[map.def.id];
  if (!area) return false;
  if (peeking) {
    // One at a time, but these steps count, so the next one is not long in coming.
    stepsSinceWild += 1;
    return false;
  }
  const met = rollEncounter(area, speciesForArea(CREATURES, map.def.id), () => dice.roll(), stepsSinceWild);
  stepsSinceWild += 1;
  if (!met) return false;
  stepsSinceWild = 0;
  walk = startWalk(tile, walk.facing);
  world!.showWalk(walk);
  visiting = null;
  save.update(({ game }) => ({ game: game && { ...markSeen(game, met.speciesId), position: here() } }));
  showKept();
  void showWild(speciesById(met.speciesId));
  return true;
}

/** A wild creature looks out of the grass for a moment. Walking on is fine. */
async function showWild(creature: SpeciesDef): Promise<void> {
  peeking = true;
  const card = wildCard(creature, readAloud);
  view!.tell(card);
  speech.speak(words.wildPeeks(creature.name));
  await world!.peek(peekSpot(map, walk), walk.at, creatureUrl(creature));
  card.remove();
  peeking = false;
}

/** Home at last: everyone wakes up, rested. */
function comeHome(door: Point): void {
  // The walk may have led further.
  walk = startWalk(door, walk.facing);
  world!.showWalk(walk);
  visiting = null;
  save.update(({ game }) => ({ game: game && { ...healAll(game), position: here() } }));
  showKept();
  openTalk({
    dialogs,
    title: words.home,
    says: words.healed,
    spoken: `${words.home} ${words.healed}`,
    readAloud,
    say: speech.speak,
  });
}

/** Puts the player on a tile of an area, looking the way they were going. */
function standIn({ map: id, ...at }: Position, facing?: Point): void {
  map = parseMap(placeNpcs(MAPS[id]!, save.data.game?.npcsBeaten ?? []));
  visiting = null;
  walk = startWalk(at, facing);
  world!.showArea(
    map,
    (map.def.npcs ?? []).map((spot) => ({ tile: spot, picture: trainerUrl(TRAINERS[spot.id]!) })),
  );
  world!.showWalk(walk);
  world!.lookAtPlayer();
}

/** Remembers where to carry on next time. */
function savePosition(position: Position): void {
  save.update(({ game }) => ({ game: game && { ...game, position } }));
  showKept();
}

const here = (): Position => ({ map: map.def.id, x: walk.at.x, y: walk.at.y });

function showTitle(): void {
  screens.show(() => {
    walking = false;
    save.refresh();
    showKept();
    const { game } = save.data;
    standIn(game?.position ?? START);
    return titleScreen({
      title: gameConfig.title,
      creatures: starters,
      hasGame: game !== null,
      note: notKept,
      holdMs: theme.motion.holdMs,
      readAloud: (says) => readAloud(() => withNote(says())),
      onPlay: carryOn,
      onNew: () => showStarters(true),
    });
  });
}

/** Goes on with the game there is, or starts the first one. */
function carryOn(): void {
  // Another tab may have started or gone on with it since the title was shown.
  save.refresh();
  const { game } = save.data;
  if (game) showArea(game.position);
  else showStarters(false);
}

/** `startingOver` says that the game there is may be replaced. */
function showStarters(startingOver: boolean): void {
  screens.show(() =>
    starterScreen({
      starters,
      readAloud,
      say: speech.speak,
      onBack: showTitle,
      onPick: (buddy) => startGame(buddy, startingOver),
    }),
  );
}

function startGame(buddy: SpeciesDef, startingOver: boolean): void {
  if (screens.changing) return;
  save.refresh();
  if (save.data.game && !startingOver) return carryOn();
  // The game being replaced may be a brother's or sister's.
  if (save.data.game) save.keepCopy();
  save.update(() => ({ game: newGame(createCreature(buddy, BUDDY_LEVEL)) }));
  void askToKeep();
  showArea(START, undefined, () => speech.speak(words.setOff(buddy.name)));
}

/** Fades to an area. */
function showArea(position: Position, facing?: Point, onShown?: () => void): void {
  const started = screens.show(() => {
    walking = true;
    standIn(position, facing);
    const buddy = speciesById(save.data.game!.party[0]!.speciesId);
    view = walkScreen({
      buddy,
      place: map.def,
      note: notKept,
      readAloud: (says) => readAloud(() => withNote(says())),
      onShown,
    });
    return view;
  });
  // At once, because the game may be closed before the fade is over.
  if (started) savePosition(position);
}

if (world) showTitle();
else screens.show(() => noticeScreen(words.noWorld, readAloud));
// Closing the game in the middle of a walk. During a fade the next place is saved already.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && walking && !screens.changing) savePosition(here());
});
keepOffline();
if (world && new URLSearchParams(location.search).has('fps')) {
  showFrameRate(kit.stage.ui, { counts: () => walking && !screens.changing, sharpness: () => world.sharpness });
}

// Lets the browser tests in e2e/ look inside. Left out of the real build.
if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
  Object.assign(window, { __test: { kit, dice, loadFigure, showArea, where: here } });
}
