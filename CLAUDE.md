# Raeomatic: read this first

Raeomatic (it was called Goal Galaxy) is a learning game: set a goal, light up the galaxies of skills on the way.
The logo writes it Rae-o-matic; everywhere else it's Raeomatic. The code, web paths, storage keys and the repo still
say starmatic (`X-Starmatic-Token`, the `starmatic/v1` route, voltarae.com/starmatic/): keep those, or saves break.
It lives at raeomatic.com (DreamHost, uploaded by `.github/workflows/deploy.yml` after each merge); GitHub Pages keeps a copy at voltarae.github.io/raeomatic. Volta works from an iPad; explain things in plain words.

## How it's built

- One page, `index.html`, holds the whole game: markup, styles and script. Keep it that way.
- `sw.js` keeps the page, fonts and icons on the device for offline use. `manifest.webmanifest`
  and `icons/` let it sit on a home screen. Add a new font or icon to `SHELL` in `sw.js`
  (a test fails if you forget).
- No server and no build step. A player's sky lives in their browser's localStorage
  (`goal-galaxy-v1`), with safety copies in IndexedDB (`goal-galaxy-safe`).
- Inside the code the old name stays: the storage keys (`goal-galaxy-…`), the `goalGalaxy:1` mark in
  sky files and the test file name. Renaming them would strand players' skies.
- Offline, every change is saved on the device. With a Raeomatic account connected, changes made offline go up
  when the connection is back (the `online` event), or the next time the game opens.
- Goals are build-your-own. Don't add preset skies to the game. Shared learning maps are Constellations:
  files in `constellations/`, listed in `constellations/index.json` and fetched only when a player opens the
  shelf (Build → Constellations, `?constellations`, `?c=<id>`, or a `#cst=` share link). Never put one inside
  `index.html`. The one exception is the example sky (`exampleSky()`), which shows the same goal, galaxies and stars
  as `constellations/registered-nurse.json`: change both together (a test checks).
- Examples and placeholders are for everyone: everyday skills (first aid, budgeting, Spanish) and the nurse, teacher and
  electrician Constellations, in plain words. Don't fill them with film terms.
- Constellations: `readConstellation()` in `index.html` and `tools/constellations.js` read the same format
  (`starmaticConstellation:1`); change both together. In a sky, a Constellation's galaxies get ids
  `cst-<id>-<galaxy>`, stars and snacks get ids hashed from their text, and `S.constellations` lists what was
  added (id, version), so adding one twice changes nothing and a newer version shows "Update ready". "Make your
  own" shares only the goal, galaxies, stars and snacks: never progress, grades, classes, the study log or
  pictures. After a merge, `constellations-index.yml` rebuilds `index.json` on `main`.
- Raeomatic accounts are optional. By default they're Raeomatic's own accounts on raeomatic.com: a must-use
  WordPress plugin in `server/` (`raeomatic-accounts.php` and `raeomatic-accounts/`: `core.php` sign-up and the account
  API at `/index.php?rest_route=/raeomatic/v1/`, `pages.php` the log in, sign up, account and privacy pages at
  `/index.php?raeo=<page>` in the game's look, `skies.php` the saves, adapted from the arcade's). `tools/deploy.py`
  uploads it to `wp-content/mu-plugins/`; `server/test/run.sh` tests it on a throwaway WordPress. Sign-up asks the
  birth month and year first (never kept): 13 or older go on (name, email, an emailed code, a password); under 13
  play without an account for now. A parent's permission is the planned later step (`raeo_kids()`). The copy on
  Volta's Arcade (arcade.voltarae.com/starmatic/) sets `STARMATIC_SERVER` to arcade accounts, in the arcade's look.
  Saves API `/index.php?rest_route=/starmatic/v1/`, connect page `/index.php?raeo=skylink`, which comes back with a device pass
  in the address (`#stm_token=…`); the game sends it in `X-Starmatic-Token`. Saves carry the version they started
  from, and a 409 means another device saved since: nothing is overwritten, the player chooses. Nothing may be sent
  to a save place before a player connects. voltarae.com no longer has Raeomatic accounts (Volta keeps her site for
  herself); only the Support page is still there.
- `window.STARMATIC_SERVER` ({kind "account"|"password", api, connect, page, name}) points a copy of the game at
  another save place; `window.STARMATIC_ACCOUNT` (a WordPress site's address) still works for older copies. Self-host
  options are in `selfhost/` (README, the one PHP file, the WordPress plugin; `tools/build_selfhost.py` makes their
  zips, `node --test selfhost/test/php-save.test.mjs` and `selfhost/test/run-wp.sh` test them). Every save place
  answers the same API, described at the end of `selfhost/README.md`; change them together.
- The service worker never handles saves: a request with `X-Starmatic-Token`, outside the game's folder, or to a
  `.php` file goes straight to the network. It keeps only the game's own page: WordPress shares the folder on
  raeomatic.com, so other pages (`/wp-admin/` and the like) are never kept.
- Tabs: Home (the Rae-o-matic header, the goal, Starla's card, the galaxy list and How it plays) and Sky (just the sky,
  with a Full screen button, `skyFullSet()`), then Starla, Classes, Study, Build and Save. The header shows on Home only.
  Each device opens on the tab it was last on (`raeomatic-view` in localStorage); the first time, Home.
- Google Drive was removed: Volta doesn't want players' skies in Google. A player's own GitHub repo is the next
  self-host option she wants; Drive maybe last, and only as the player's own choice.
- No pop-ups: forms and details open as their own page through `openSheet()`. Write a page with its buttons in a
  last `.actions` row; they move into the bar at the top (Cancel/Close become Back, an `id` ending `-del` stays
  at the bottom). Buttons and fields are at least 44px tall. Volta plays on an iPad and a phone.
- Starla is a guide first: `guidePlan()` reads the sky and lists Now / Coming up / the way through the sky. Steps
  are worked out fresh each time, never stored; only the focus galaxy is kept (`S.orbit.focus`).
- Set-up with Starla (`wizard()`): one page per step through `openSheet()`. The answers are a draft in
  `goal-galaxy-wizard` (localStorage) until the last step, which builds the sky with `wizSky()` and opens it or
  adds it with `mergeSky()`. Galaxies may have optional `start` and `end` dates (`galDates()`); a galaxy without
  dates has no keys for them.
  Galaxies may also have an optional `group` (`galGroup()`): the constellation they belong to, like "Work". With two
  or more groups the sky shows chips to look at one at a time (kept in `goal-galaxy-view-group`); a galaxy without one
  has no key for it. A Constellation added from the shelf puts its galaxies in a group named after it.
- Starla can be renamed (`S.orbit.name`, `ON()` in the code). The category "Starla Tutor XP" keeps its name.
- Pocket Starla (`pocketOpen()`, the `#pocket-fab` corner button drawn by `pkFab()` in `render()`, a tiny copy of the keychain):
  a virtual pet on the original keychain, in a panel at the side (`#pkp`, like Amp's in Voltamatic) so the rest of the
  game stays in view and works. The panel's bar has a lock (`pkPinned()`, `raeomatic-pocket-locked` in localStorage on
  this device): locked, she stays open on every tab and opens with the game next time, and Escape doesn't close her;
  Close unlocks. Opening any page (`openSheet()`, so Build and Save too) closes her when she's unlocked; locked, the page opens
  to her left (800px and wider; the tabs move over from 1100px). `#pocket` or `#pocket-<screen>` is her own page (`body.pk-page`, `pkPageOn()`): only the keychain,
  filling the window, for a small screen that will show just her; the keys work with nothing focused there, Escape
  never closes it, and her Menu has the way back to Raeomatic. The device is always called Pocket Starla; only the pet takes
  her name (`ON()`), shown on her plate as `NAME · LV n`. Six screens (`PK_TABS`): Home (her meters, a thought bubble of the
  next step, `pkNext()`, read as "I'm thinking about…", and did-you-know tips, `PK_DYK`), Snack (a note for her quiz, saved
  as a snack in the sky), Quiz (the same questions and rewards as her page), Due (open quests; late ones are tagged
  "Past due" and turn in for 0 or any points), Missions (`PK_MIS`, ticked by the work or by hand, plus up to five goals of
  your own) and My Sky (what's done so far, for this device's sky or, read only, any sky in the player's account).
  Meters: Fuel is her bot fuel (`orbFuel()`); Fun and Rest drift by the hour (`pkRoll()`) and never drop below 8 or block
  play. `S.orbit.pocket` (`color, clear, d, done, all, base, days, last, own, fun, rest, t, lights, dykI`) is cleaned by
  `pocketFrom()`, which also reads the old `shell, cl` fields. The Menu button is in the panel's top bar, just left of Close (on her own page the
  bar shows only Menu), and what it opens lies over the keychain, so the keychain never changes size: Bookmark, then About Pocket Starla, Case (Clear plus
  four colors) and Her name, folding open one at a time (`pkFold()`, `pkS.sec`), then "Starla on GitHub" and "Thank
  Volta" (`PK_THANKS`, the voltarae.com pay page). About says what moves each meter (`pkAboutBody()`); the Starla page
  has the same under "What is Pocket Starla?"
  (`pocketAboutHTML()`). Messages show on the screen itself (`.pk-msg` at the top of `.pk-scr`); there's no strip under it.
  Keys (`data-k`): a cross pad (up/prev/nxt/dn round a `.pk-hub` dimple) with Move in its corner, a big round ent and a
  small esc. Up/Down scroll the screen, Left/Right change it, Escape goes back to Home and from there closes (unless
  locked). Enter's job per screen is `pkEnter()`. The screen's height (`--pk-h`) comes from `pkFit()`: what's left in
  the panel, or the whole window on her page, where the hash follows the screen (`pocketAsked()`).
  Test: `tests/pocket.spec.js`.
- Reports (the Reports tab, `reportsView()`): a record of what got done, not only what's next. `reportStart()` picks a
  stretch of time (`rpPeriod()`: this month, last month, this year, a term from one class's dates, or the player's own),
  `reportDraft()` fills it from the sky (quests turned in, stars lit, notes made, study logged, classes finished), and
  `reportEdit()` is one page to untick wins and add people, hard things, proud moments, numbers and what's next. Saved
  reports live in `S.reports` (cleaned by `reportsFrom()`), so they travel in files and account saves; each draws as its own
  little constellation (`rpSky()`) with one line from Starla (`rpStarla()`, written in the page, no AI). Quests keep the day
  they were turned in (`doneOn`) and stars the day they were lit (`on`); things finished before those were kept show as
  "earlier" wins the player can add. A report is also a way in: "Log your work" rows (what, galaxy or a new one, kind, hours,
  a date inside the report, "I can do this now") become study lines (XP at that kind's rate) and lit stars when saved,
  so work done before it was ever in the sky still counts; `rpLogSummary()` is Starla's live summary of them, and the
  report keeps `logged` and `summary`. Periods: a day, a week, a month, a year, a term or the player's own dates.
  Deleting a report leaves the logged work in the sky. Test: `tests/reports.spec.js`.
- The star bot was called Orbit until December 2026. Inside the code and in sky files she is still `orbit`
  (`S.orbit`, `orbitView`, the `orbit` tab id); renaming those would strand players' skies. Study log lines made
  before the change keep the title "Orbit Tutor quizzes".

## License and names

- The code is AGPL-3.0-or-later (`LICENSE`), copyright Volta Rae. Anyone may use, change and share it; anyone who
  runs a changed copy for others (online included) must share their changed code under the same license.
- The names Raeomatic and Starla and the logo are Volta's (`NOTICE.md`): a changed version needs its own names.
- AGPL section 13: the game must keep a visible link to its source (the footer's "open source (AGPL)" link).
- Donations: the footer's "Support Raeomatic" goes to voltarae.com/starmatic/support/ (Stripe, run by the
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
