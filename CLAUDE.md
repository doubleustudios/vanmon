# Working on this game

VanMon: a world of blocks to walk through, full of creatures our kids drew. Built with Three.js, TypeScript (strict) and Vite. It is for children of 5 to 10, on an iPad first and a computer second. It is being remade in 3D from an older 2D game in steps; the rules in `src/logic` came from there with their tests.

## Where things belong

| Folder | Holds | Rules |
| --- | --- | --- |
| `src/game.config.ts` | The game's id, title and size | Everything that needs the name or save key reads it from here |
| `src/theme.ts` | Every colour and type size, the corner and the menus' motion times, and the colours of every block | Nothing in `src/ui`, `src/world`, `src/kit` or `src/logic` writes its own colour or type size. A test checks, and takes any `0x` number of 6 to 8 digits for a colour. How fast things move in the world stands beside what moves |
| `src/data` | The creatures, trainers and maps | A creature, trainer or map that cannot work stops the tests. Never rename a creature's `id`: saved games point to it |
| `src/logic` | The rules of the game | Pure functions with unit tests. No Three.js, no page, no clock, no `Math.random` (they are handed a dice) |
| `src/world` | The 3D world | Draws, and reports taps. It decides nothing, and holds no words and no buttons |
| `src/ui` | This game's screens | HTML made from kit parts. Their words are in `src/ui/words.ts`; names are in `src/data`, and the kit brings its own few |
| `src/kit` | What every game of the studio shares | Knows nothing about this game. Never imports from `data`, `logic`, `world` or `ui` |
| `src/main.ts` | Joins it all together | Which screen follows which, and what a step leads to |
| `tools` | Build-time: page title, iPad install, offline play | Rarely needs a change |

Two exceptions, both on purpose: a new creature's `uid` comes from `crypto.getRandomValues`, because it is only a name tag that never affects play; and the sentences of battles and trainers stay in `src/logic` and `src/data`, beside the rules that choose them.

## The world

`createWorld` in `src/world/world.ts` returns what `src/main.ts` needs: `showArea`, `showWalk`, `lookAtPlayer`, `peek` and `mark`. Everything is measured in map tiles: x goes right, z comes towards you, y goes up, and tile (3, 5) reaches from 3 to 4 and from 5 to 6.

- **Blocks** (`grid.ts`, `models.ts`): a `VoxelGrid` is a box of coloured blocks, and `toGeometry` turns it into triangles. `build-area.ts` builds a whole map, 8 blocks to a tile, from the same letters the rules walk on. To change how a tile looks, change its entry in `BUILD`.
- **Creatures and trainers** (`voxelize.ts`, `figure.ts`): made from their SVG picture when they are first needed. Nobody builds them by hand, so a new drawing is enough. They lean back a little and turn to the camera, so their face can always be seen.
- **Taps and drags** (`finger.ts`): any finger can tap, and the first to move turns the view. A tap gives the tile that was touched and the tile behind it on the ground; `tapTarget` chooses.
- **Time**: the world is drawn all the time, also behind a dialog. `passTime` in `src/main.ts` says whether time is passing in the game.
- **Shadows** are drawn again only when something that casts one has moved (`shadows.ts`). Set `castShadow` on anything new that should have one.
- **Speed**: put `?fps` after the address to see how smoothly it runs. It should stay at 50 or more on an iPad while walking.

## The kit

`createKit` in `src/kit/kit.ts` returns everything below. `src/main.ts` shows most of them in use.

- **Parts** (`parts.ts`): `button`, `iconButton`, `panel`, `row`, `text`, `progressBar`, `scoreCounter`. See them all at `/showcase.html` while `npm run dev` runs. Always use these for anything pressed (`makeButton` when it holds something else); they act on release, work with mouse, touch and keyboard, and are big enough for small fingers.
- **Screens** (`screens.show(() => screen)`): fades between screens and ignores a second tap.
- **Dialogs** (`dialogs.open({ title, content })`): pauses the game, holds keyboard focus, gives both back.
- **Icons** (`icons.ts`): add one there if none fits.
- **Hold** (`hold.take()`): pauses the game until the function it returns is called. `hold.held` says whether it is paused.
- **Sound** (`sound.play('collect')`). To add one: put a recipe in `scripts/make-sounds.mjs` and run `npm run sounds`, or add a file of your own to `src/assets/sounds`; import it in `src/sounds.ts` and add its name to the type there, as in `Record<KitSound | 'bump', string>`; and give it a line in `src/assets/sounds/SOURCES.md` with its source and licence. A test checks that last one.
- **Read aloud** (`readAloud(() => words)`): a button for any screen or dialog. Every one that has words gets one. Only the message to turn an iPad has none, because its picture says it.
- **Save** (`save.data`, `save.update(...)`): its shape is in `src/logic/progress.ts`. `save.kept` is false when nothing can be kept; tell the player.
- **Quiz** (`quiz({ operation, largest, questions, onFinish })`): opens over the game at any time.

## Rules that are easy to break

- **HTML lengths are game units.** `100px` in `src/ui` CSS is 100 of the units the window is divided into: at least 1280 across and 720 down, and more one way when the window is another shape.
- **Changing what is saved** means raising `version` and adding a migration from the old version. Children lose their progress otherwise. Never change a released game's `id`.
- **Leaving anything out of a save** in `repair` (`src/logic/progress.ts`) must answer `lost: true`. A copy is kept then, and an older copy of the game knows to leave a newer game's save alone.
- **Before replacing someone's game**, call `save.refresh()` and `save.keepCopy()`: another tab may have moved on, and the game may be a brother's or sister's.
- **Reduced motion:** wrap anything that moves for decoration in `prefersReducedMotion()`.
- **One world for the life of the page.** Show another area in it; never make a second one. Call `dispose()` on a geometry that is not used again.
- **The browser can take the graphics away** and give them back. Three.js puts back what it knows of; anything drawn only once in a while must be asked for again, as the shadows are.
- Addresses are relative (`base: './'`), because every game lives in its own folder on GitHub Pages. Import assets; do not write `/assets/...`.

## Before calling something done

```
npm run typecheck && npm test && npm run build
```

`npm run e2e` plays the built game in real browsers, and runs on every pull request. `e2e/game.ts` is how those tests look inside the game and at the colours on the screen; `site.ts` serves it the way GitHub Pages does. When how something looks changes on purpose, the places in those tests move with it.

## Words for children

Short sentences and plain words. Kind when something goes wrong: "So close!", never "You lose". Everything a child needs to know can be read aloud.
