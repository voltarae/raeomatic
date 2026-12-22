# Constellations

A Constellation is a learning map anyone can share: a goal, the galaxies of skills on the way (in the order to
learn them), the stars in each galaxy (things you'll be able to do), and optional snacks for Starla, the star
bot, to quiz you on. Like a game cartridge: pick one off the shelf and it becomes your sky, or a new part of it.

Every `.json` file in this folder is one Constellation, and the game's shelf lists them all:
**[Open the shelf](https://raeomatic.com/?constellations)**, or in the game: **Build → Constellations**.

## Add yours

You don't need to install anything.

1. **Make it in the game.** Build your sky, then open **Build → Constellations → Make your own**. Fill in the
   title, what people will learn and your name, and choose the galaxies to share. Your progress, grades,
   classes, study log and pictures always stay out.
2. **Tap "Open GitHub".** GitHub opens a new file in this folder with your Constellation already in it (if it's
   long, the game copies it: paste it into the big box). Sign in to GitHub if it asks.
3. **Propose the change.** At the bottom, choose **Propose changes**, then **Create pull request**. Say in a line
   who it's for.

The checks run on your pull request and say in plain words if anything needs fixing. Once it's merged, your
Constellation is on the shelf for everyone, usually within a few minutes.

No GitHub account, or would rather not? Use **[Share a Constellation](https://github.com/voltarae/raeomatic/issues/new?template=constellation.yml)**
(still needs a GitHub sign-in) or send someone your share link from the game: a share link carries the whole
Constellation, no library needed.

## Make it for everyone

Write for someone starting from zero, in plain words. Say what each short name (like CPR or IEP) means in a snack. Go wider than the
skill itself: the certificates, costs, paperwork, people skills and life skills someone will need along the way. If steps
depend on where people live, say so in the summary.

## The file

Start from [`_template.json`](_template.json) if you'd rather write one by hand. Name the file after its id:
`electrician.json` has `"id": "electrician"`. [`electrician.json`](electrician.json), [`registered-nurse.json`](registered-nurse.json) and [`school-teacher.json`](school-teacher.json) are full examples.

| Field | What it is |
|---|---|
| `starmaticConstellation` | Always `1`. |
| `id` | Lowercase letters, numbers and dashes, up to 60. The file name, without `.json`. Never change it once it's shared. |
| `title` | What people will learn, up to 80 characters. |
| `summary` | Who it's for and what they'll be able to do, up to 300. |
| `by` | Your name or GitHub name, up to 60. `link` (optional) is a page about you, starting `https://`. |
| `license` | How others may share it: `CC-BY-SA-4.0` (the default), `CC-BY-4.0` or `CC0-1.0`. |
| `version` | `1` to start. Add 1 when you change it, so players see **Update ready**. |
| `emoji`, `color`, `tags` | For the cartridge on the shelf. Colors: Teal, Blue, Pink, Violet, Orange, Green. Up to 8 tags. |
| `goal` | `{"title": …, "why": …}`: what someone becomes or can do by the end. |
| `galaxies` | 1 to 30 skills, in the order to learn them. Each has an `id`, `name`, `emoji`, `color`, `target` level (1 to 100), `after` (`null`, or `{"galaxy": "<id>", "level": 5}` to open once another galaxy reaches a level) and 1 to 40 `stars`. |
| `snacks` | Optional, up to 300. Each has a `galaxy` id, a `type` and a `title`. `fact`, `term`, `formula`, `person` and `think` (a question to think through, with a way to think about it as its `body`) have a `body`; `list` and `steps` have 2 to 20 `items`; `date` has a `date` like `1969-07-20`. Any snack may have a `note`. |

Write stars as things you can be seen doing: "Cook three simple meals", not "Understand cooking". Keep facts
true and say where they come from in a snack's `note` when it helps.

## Rules

- Share only what's yours to share, or what its owner's license allows. No copied course material, no one
  else's test questions, nothing behind a paywall.
- No pictures, links to sign-up pages, ads or personal details (yours or anyone else's).
- By opening a pull request you agree that your Constellation is shared under the license in its file. The
  game itself stays under its own license (AGPL, see the [top folder](../README.md)).
- Fixing someone else's Constellation? Open a pull request that raises its `version` and say what you changed.

## For maintainers

`node tools/constellations.js` checks every file and rewrites `index.json` (the shelf's list). The checks in
`tests/constellations.spec.js` run on every pull request. After a merge, `.github/workflows/constellations-index.yml`
rebuilds `index.json` on `main` and publishes the site, so contributors never have to touch it.
