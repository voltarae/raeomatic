# Starmatic: read this first

Starmatic (it was called Goal Galaxy) is a learning game: set a goal, light up the galaxies of skills on the way.
It lives at voltarae.github.io/goal-galaxy. Volta works from an iPad; explain things in plain words.

## How it's built

- One page, `index.html`, holds the whole game: markup, styles and script. Keep it that way.
- `sw.js` keeps the page, fonts and icons on the device for offline use. `manifest.webmanifest`
  and `icons/` let it sit on a home screen. Add a new font or icon to `SHELL` in `sw.js`
  (a test fails if you forget).
- No server and no build step. A player's sky lives in their browser's localStorage
  (`goal-galaxy-v1`), with safety copies in IndexedDB (`goal-galaxy-safe`).
- Inside the code the old name stays: the storage keys (`goal-galaxy-…`), the `goalGalaxy:1` mark in
  sky files and the test file name. Renaming them would strand players' skies.
- Offline, every change is saved on the device. With a Starmatic account connected, changes made offline go up
  when the connection is back (the `online` event), or the next time the game opens.
- Goals are build-your-own. Don't add preset skies to the game. Shared learning maps are Constellations:
  files in `constellations/`, listed in `constellations/index.json` and fetched only when a player opens the
  shelf (Build → Constellations, `?constellations`, `?c=<id>`, or a `#cst=` share link). Never put one inside
  `index.html`.
- Constellations: `readConstellation()` in `index.html` and `tools/constellations.js` read the same format
  (`starmaticConstellation:1`); change both together. In a sky, a Constellation's galaxies get ids
  `cst-<id>-<galaxy>`, stars and snacks get ids hashed from their text, and `S.constellations` lists what was
  added (id, version), so adding one twice changes nothing and a newer version shows "Update ready". "Make your
  own" shares only the goal, galaxies, stars and snacks: never progress, grades, classes, the study log or
  pictures. After a merge, `constellations-index.yml` rebuilds `index.json` on `main`.
- Starmatic accounts are optional: skies saved on voltarae.com (WordPress, in the voltarae.com repo under
  `themes/volta/starmatic/`, API `/wp-json/starmatic/v1/`). Connecting sends the player to
  `/starmatic/connect/`, which comes back with a device pass in the address (`#stm_token=…`); the game sends it
  as `X-Starmatic-Token`. Saves carry `base` (the version this copy started from); a `409` means another device
  saved first, and the player chooses. Nothing may be sent to voltarae.com before a player connects.
  Google Drive was removed: Volta doesn't want players' skies in Google.
- No pop-ups: forms and details open as their own page through `openSheet()`. Write a page with its buttons in a
  last `.actions` row; they move into the bar at the top (Cancel/Close become Back, an `id` ending `-del` stays
  at the bottom). Buttons and fields are at least 44px tall. Volta plays on an iPad and a phone.
- Starla is a guide first: `guidePlan()` reads the sky and lists Now / Coming up / the way through the sky. Steps
  are worked out fresh each time, never stored; only the focus galaxy is kept (`S.orbit.focus`).
- Set-up with Starla (`wizard()`): one page per step through `openSheet()`. The answers are a draft in
  `goal-galaxy-wizard` (localStorage) until the last step, which builds the sky with `wizSky()` and opens it or
  adds it with `mergeSky()`. Galaxies may have optional `start` and `end` dates (`galDates()`); a galaxy without
  dates has no keys for them.
  Galaxies may also have an optional `group` (`galGroup()`): the constellation they belong to, like "Film". With two
  or more groups the sky shows chips to look at one at a time (kept in `goal-galaxy-view-group`); a galaxy without one
  has no key for it. A Constellation added from the shelf puts its galaxies in a group named after it.
- Starla can be renamed (`S.orbit.name`, `ON()` in the code). The category "Starla Tutor XP" keeps its name.
- Pocket Starla (`pocketOpen()`, the `#pocket-fab` corner button drawn by `pkFab()` in `render()`): a keychain device in `openSheet()`.
  Missions are checked from the sky itself (`PK_MIS`); claims go through `orbGain()`. It keeps `S.orbit.pocket`
  (`shell, d, cl, base, days, last`, cleaned by `pocketFrom()` in `orbitFrom()`). The screen scrolls inside and its height (`--pk-h`)
  comes from `pkFit()`: what's left in the window, the same on every tab (a slimmer `pk-tight` keychain in short windows).
  Keys (`data-k`): a cross pad `.pk-pad` (up/prev/nxt/dn round a plain `.pk-hub` dimple), a big round ent and a small esc (`.pk-sm`) in their wells;
  Up/Down scroll the screen (pad buttons and arrow keys), Left/Right change the tab; Escape goes back to the menu on
  Home and from there closes; the keys work page-wide while it's open (`pkKeys`). Enter's job per screen is `pkEnter()`.
  Move is printed top left beside the pad, Enter and Esc over their own keys (`.pk-kb`), and the `.pk-mark` name (Pocket Starla) under those two. In a slim footer under the keychain, `.pk-dock` has Bookmark (`pkBook`: share sheet or copied link), Home (Starmatic home) and About (About Starla). Home puts Starla beside her name and meters so the whole screen fits a phone. When the screen has more below, a fade and a "More" tag show at its foot (`pkMore`); tapping the tag does what Down does. `#pocket` or
  `#pocket-<tab>` opens it (`pocketAsked()` at start and on hashchange); the hash follows the tab and `closeSheet()` drops it.
  Test: `tests/pocket.spec.js`.
- The star bot was called Orbit until December 2026. Inside the code and in sky files she is still `orbit`
  (`S.orbit`, `orbitView`, the `orbit` tab id); renaming those would strand players' skies. Study log lines made
  before the change keep the title "Orbit Tutor quizzes".

## License and names

- The code is AGPL-3.0-or-later (`LICENSE`), copyright Volta Rae. Anyone may use, change and share it; anyone who
  runs a changed copy for others (online included) must share their changed code under the same license.
- The names Starmatic and Starla and the logo are Volta's (`NOTICE.md`): a changed version needs its own names.
- AGPL section 13: the game must keep a visible link to its source (the footer's "open source (AGPL)" link).
- Donations: the footer's "Support Starmatic" goes to voltarae.com/starmatic/support/ (Stripe, run by the
  voltarae.com repo). Never put payment code or keys in this repo.

## Changing it

1. Always work through a pull request. Never push to `main`.
2. Every pull request runs the tests in `tests/` (the real page in a real browser, at phone size).
   Add or update a test with every change in behavior.
3. A pull request merges itself once its checks are green (`merge-when-green.yml`), and the site
   publishes. To hold one back, make it a draft or add the label `hold`.
4. A pull request that changes a file in `.github/workflows/` can't merge itself. Merge it by hand
   once its checks are green.

## Running the tests

```
cd tests
npm install
npx playwright install chromium
npx playwright test
```

## Saved files

A sky file is the game's own JSON: `{goalGalaxy:1, goal, galaxies, courses, study, snacks, orbit, constellations}`. Read
`normalize()`, `friendly()` and `mergeSky()` in `index.html` before changing the shape; old files
must keep opening. Ids of galaxies, stars, classes and quests are how "Add to my sky" matches
things, so never renumber them in a file someone may already have loaded.
