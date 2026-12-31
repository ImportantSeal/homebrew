# Homebrew

Browser-based drinking game with plain HTML, CSS, and modular JavaScript.

I am very lazy with documentation. This README will probably get nicer on some bleak rainy day.

## Run

Install dependencies once:

```bash
npm install
```

Run locally with Vite:

```bash
npm run dev
```

Production preview:

```bash
npm run build
npm run preview
```

The source files are still plain HTML, CSS, and modular JavaScript. Vite is only used for local serving and production builds.

## Structure

- `index.html` - app shell and modal markup
- `js/app.js` - app entry and game data validation
- `js/setup.js` - player setup screen
- `js/state.js` - runtime state factory and reset logic
- `js/gameData.js` - cards, items, penalties, actions, effects
- `js/logic/` - deck, effects, penalties, card schemas, flow state
- `js/game/controller.js` - main game controller
- `js/game/controller/cardHandlers/` - card selection flows
- `js/ui/` - DOM rendering and UI adapters
- `vite.config.mjs` - Vite build config for GitHub Pages
- `.github/workflows/pages.yml` - GitHub Pages deploy workflow
- `tests/` - Node test suite with a lightweight DOM harness

## Scrolling Banner Manual Text

The setup-screen scrolling banner is the `<div id="commit-banner">` block in `index.html`.

Add manual banner messages to its `data-manual-texts` attribute as a JSON array:

```html
data-manual-texts='["First message", "Second message"]'
```

The banner code also accepts `data-manual-text="First message | Second message"` for quick pipe-separated text. The parsing and rendering logic lives in `js/ui/commitBanner.js`.

## Build and Deploy

GitHub Pages deploys the generated `dist/` folder.

Vite bundles the app and gives production CSS/JS files content hashes, so browsers pick up new versions without manually changing cache-busting query strings.

The GitHub Pages base path is `/homebrew/`.

Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**.
Publishing directly from a branch skips the build and can overwrite the site with a copy missing Legacy Mode.

Do not edit `dist/` by hand. Run:

```bash
npm run build
```

## Legacy Mode

Open **Player Setup → Settings → Legacy Mode**. Each link opens an independent
copy with its own player list and original deck. **Back to latest** on its setup
screen returns to the current game. Switching versions starts a fresh setup.

- **Main** opens by default and highlights stable milestones with major gameplay changes.
- **Archive** includes the first prototype, major gameplay changes and substantial
  deck expansions. Choose **Oldest first** for the first prototype
  or **Newest first** for the most recent snapshot. Search by title, feature,
  date (including YYYY-MM-DD) or commit prefix, or filter by **Stable only**.
- **Calendar** shows months with releases. Pick a highlighted day to see all
  versions from that date. **Full month** clears the day filter.

The archive keeps its search and order when you switch views. Stable versions
have been checked for game start and card selection. Original bugs may remain.

Use a full Git checkout with Git, tar and Node 22.12+ available. For shallow
clones run `git fetch --unshallow` first. Both `npm run dev` and `npm run build`
prepare the historical games in the ignored `legacy-games/` directory.
The dev server reuses existing snapshots when the build inputs haven't changed.
For VS Code Live Server, run `npm run build:legacy` once before opening the
project's `index.html`. Repeat after changing the manifest.
Vite serves them locally and includes them in `dist/legacy/` for Pages.

Choose a snapshot when it introduces a major mechanic, a new minigame or a
substantial deck expansion. Group smaller changes into the next milestone.
Individual cards, cosmetic changes and bug fixes do not need separate entries.

To add a version, insert a unique URL slug, display name, date, description,
full commit SHA and `"stable": false` in [legacy-versions.json](legacy-versions.json).
Keep the list newest first, including entries on the same day. Set `stable` to
`true` after testing setup, dealing and a card action. Add `"main": true` only
to stable versions that mark major changes in gameplay. Pick a trusted
commit from this repository with an HTML setup screen and local CSS and JS
modules. The builder uses the current Vite installation and exports only the
game files. It adds a return link, isolates the historical settings keys and
disables the latest-commit banner. If a snapshot uses a different setup heading,
storage convention or dependency, check the adapters in `legacy.mjs` and
`build-legacy.mjs`. Restart the dev server after changing the manifest.

Run `npm run qa` and test the links and gameplay in `npm run preview` before publishing.

## Runtime Flow

1. `js/app.js` validates configured action/effect codes.
2. Setup creates players and starts the game controller.
3. `dealTurnCards` fills `state.currentCards` with three cards.
4. `renderCards` paints those cards.
5. Card clicks route through `cardHandlers.js`.
6. Plain cards, object cards, penalties, choices, effects, and items each continue in their own small flow module.

## My Decks

Open **Deck Editor → My Decks** to choose, create, duplicate, rename or delete a deck. Press **Save deck** to use the selected deck in the game and remember your choice and edits in this browser.

Use **Export JSON** to share or back up the selected deck, including custom cards and deal chances. To add a copy, choose **Import JSON**, select the file and click **Save deck**. Try the [example deck](examples/mokkipeli.json).

## Card Data

Main card locations:

- Normal cards: `gameData.normalDeck`
- Penalty cards: `gameData.penaltyDeck`
- Items: `gameData.itemCards`
- Challenge cards: `gameData.socialCards`
- Crowd cards: `gameData.crowdChallenge.subcategories`
- Special cards: `gameData.special.subcategories`

Prefer structured card fields over text parsing:

```js
{
  id: "drink_3",
  type: "plain",
  name: "Drink 3",
  drink: { scope: "self", amount: 3 }
}
```

Useful plain-card fields:

- `drink: { scope: "self" | "all", amount }`
- `give: { amount }`
- `penaltyCall: "single" | "group"`

Useful object-card fields:

- `name`
- `instruction`
- `action: ACTION_CODES.SOMETHING`
- `effect: { type: EFFECT_TYPES.SOMETHING, turns, needsTarget }`
- `leaderboardTopic`
- `minPlayers` / `maxPlayers` - the card only appears when the player count is within these limits

## Test One Card

Use `js/dev/testCard.js`.

Default random deck:

```js
export const testCard = null;
export const testSubcard = null;
```

Force an existing card by id or name:

```js
export const testCard = "drink_3";
export const testSubcard = null;
```

Force a new plain card:

```js
export const testCard = makeMixCard("test_mix", "Drink 2, Give 1", 2, 1);
export const testSubcard = null;
```

Force an existing Special/Crowd/Challenge subcard:

```js
export const testCard = "Special Card";
export const testSubcard = "Drink and Draw Again";
```

Paste a copied subcard directly:

```js
export const testCard = {
  name: "Drink and Draw Again",
  instruction: "Drink 1. Your turn does not pass; draw new cards.",
  action: ACTION_CODES.DRINK_AND_DRAW_AGAIN
};
export const testSubcard = null;
```

Paste an effect subcard:

```js
export const testCard = {
  name: "Left Hand Rule",
  instruction: "For the next 6 turns, everyone drinks with their LEFT hand.",
  effect: { type: EFFECT_TYPES.LEFT_HAND, turns: 6 }
};
export const testSubcard = null;
```

When test mode is active, all three cards are the forced card and no mystery card is hidden.

If random cards appear, the string did not match any known id/name. Check spelling or paste the object directly.

Always reset both exports to `null` before committing normal gameplay changes.

### Test Boss Fight faster

Normally the boss meter needs about 90 card picks to reach 500. To summon Krapula, the hangover boss, after about 5 picks, set the multiplier in `js/dev/testCard.js`:

```js
export const testBossCharge = 20;
```

Then turn on Boss Fight in the setup screen or in Tools. Set it back to `1` before committing.

## Manual Card Test Checklist

1. Edit `js/dev/testCard.js`.
2. Hard refresh the browser.
3. Start a game with enough players for the card flow.
4. Confirm all three visible cards are the target card.
5. Click the card and finish every modal, choice, penalty, item, or target-pick step.
6. Check Card History and Stats for the expected side effects.
7. Redraw or advance turns to repeat the same card safely.

For action/effect cards, also run the automated tests before trusting the manual result.

## Checks

```bash
npm test
npm run lint
npm run typecheck
npm run build
npm run build:verify
```

Full local QA:

```bash
npm run qa
```

## Notes

- The project uses native ES modules.
- Vite is used for build output and hashed production assets.
- Tests run in Node with `node:test`.
- DOM-heavy tests use `tests/domHarness.js`.
- `build:verify` checks local imports and the built `dist` assets.
- `typecheck` validates game data contracts, not TypeScript types.
