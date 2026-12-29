# VanMon

Walk through a world of blocks and meet the creatures our kids drew.

Tap where you want to go, and drag to look around. Tap a trainer to talk to them, go home to feel better, and look out for wild creatures in the tall grass.

Made from the W Studios game starter with [Three.js](https://threejs.org), TypeScript and Vite.

## Play it here

Needs Node 22 or newer.

```
npm install
npm run dev
```

## Put it online

Once: open **Settings > Pages** and choose **GitHub Actions** as the source, then open **Actions > Put the game online** and press **Run workflow**. After that it goes online by itself on every merge to `main`.

On an iPad, open the game's address in Safari, tap **Share**, then **Add to Home Screen**. After its first run it works with no network.

## Check it

| Command | What it does |
| --- | --- |
| `npm test` | Checks the rules, the shared parts and the theme |
| `npm run build` | Checks the types and builds the game into `dist` |
| `npm run e2e` | Plays the built game in real browsers. Run `npx playwright install chromium webkit` once first |
| `npm run icons` | Remakes the app icons from `public/icons/icon.svg` |
| `npm run sounds` | Remakes the sound effects from `scripts/make-sounds.mjs` |

While `npm run dev` is running, `/showcase.html` shows every button, panel and icon. With `?fps` after the game's address it shows how smoothly it runs.

`CLAUDE.md` says where everything belongs.

## Credits

- [Three.js](https://github.com/mrdoob/three.js), MIT licence
- [Fredoka](https://github.com/hafontia/Fredoka-One) typeface, SIL Open Font License 1.1
- Sounds: see `src/assets/sounds/SOURCES.md`
