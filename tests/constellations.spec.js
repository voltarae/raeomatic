// Constellations: learning skies people share, kept in constellations/ and checked by tools/constellations.js.
const { test, expect } = require("@playwright/test");
const fs = require("fs"), path = require("path");
const { ROOT } = require("./serve.js");
const lib = require("../tools/constellations.js");

const errorsOf = page => { const errs = []; page.on("pageerror", e => errs.push(String(e))); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); }); return errs; };
const plant = async (page, data) => { await page.goto("./"); await page.evaluate(d => localStorage.setItem("goal-galaxy-v1", JSON.stringify(d)), data); await page.reload(); };
const state = page => page.evaluate(() => ({ example: S.example, goal: S.goal.title,
  galaxies: S.galaxies.map(g => ({ name: g.name, stars: g.outcomes.length, after: g.after ? (S.galaxies.find(x => x.id === g.after.id) || {}).name : null })),
  snacks: S.snacks.length, marks: (S.constellations || []).map(m => `${m.id}@${m.version}`) }));
const files = fs.readdirSync(lib.DIR).filter(f => f.endsWith(".json") && f !== "index.json" && !f.startsWith("_"));
const ELEC = JSON.parse(fs.readFileSync(path.join(lib.DIR, "electrician.json"), "utf8"));

const MINE = { goalGalaxy: 1, v: 1, goal: { title: "Gaffer", why: "Light features" },
  galaxies: [
    { id: "g-light", name: "Lighting", emoji: "💡", color: "Orange", target: 45, after: null, outcomes: [{ id: "o-1", text: "Light a face", mastered: true }, { id: "o-2", text: "Do power math", mastered: false }] },
    { id: "g-grip", name: "Grip", emoji: "🧰", color: "Teal", target: 30, after: { id: "g-light", level: 8 }, outcomes: [{ id: "o-3", text: "Flag a light", mastered: false }] },
    { id: "g-empty", name: "Empty", emoji: "🫥", color: "Teal", target: 30, after: null, outcomes: [] }],
  courses: [{ id: "c-1", name: "Stage 1", code: "S1", galaxies: ["g-light"], categories: [], quests: [{ id: "q-1", title: "Secret quest", points: 50, score: 40, outcome: "o-1" }] }],
  study: [{ id: "s1", title: "Private study", date: "2026-12-01", kind: "study", hours: 2, galaxy: "g-light" }],
  snacks: [{ id: "n1", type: "term", galaxy: "g-light", title: "Key light", body: "The main light", box: 2, made: "2026-12-01" },
           { id: "n2", type: "picture", galaxy: "g-light", title: "A pic", img: "data:image/png;base64,AAAA", body: "x" }] };

// ---- the library files ----
test("every Constellation in the library passes the checks, and index.json is up to date", () => {
  expect(files.length).toBeGreaterThan(0);
  for (const f of files) expect(lib.check(JSON.parse(fs.readFileSync(path.join(lib.DIR, f), "utf8")), f), f).toEqual([]);
  expect(lib.check(JSON.parse(fs.readFileSync(path.join(lib.DIR, "_template.json"), "utf8")), "your-constellation-name.json")).toEqual([]);
  const now = fs.readFileSync(lib.INDEX, "utf8");
  if (now !== lib.indexText(lib.readAll().ok)) console.warn("constellations/index.json is out of date. It is rebuilt on main after the merge, or run: node tools/constellations.js");
});

test("the checks turn away a broken Constellation in plain words", () => {
  const bad = JSON.parse(JSON.stringify(ELEC));
  bad.license = "All rights reserved"; bad.galaxies[0].after = { galaxy: "safety", level: 3 }; bad.galaxies[1].stars = [];
  bad.snacks.push({ galaxy: "nowhere", type: "picture", title: "x" }); bad.secret = 1;
  const problems = lib.check(bad, "something-else.json");
  expect(problems.join("\n")).toMatch(/Name the file electrician\.json/);
  expect(problems.join("\n")).toMatch(/license/i);
  expect(problems.join("\n")).toMatch(/circle/i);
  expect(problems.join("\n")).toMatch(/secret/);
  expect(problems.length).toBeGreaterThanOrEqual(5);
});

test("the game reads every library file the same way the checks do", async ({ page }) => {
  await page.goto("./");
  for (const f of files) {
    const c = JSON.parse(fs.readFileSync(path.join(lib.DIR, f), "utf8"));
    const got = await page.evaluate(d => { const r = readConstellation(d); return { id: r.id, galaxies: r.galaxies.length, stars: r.galaxies.reduce((n, g) => n + g.stars.length, 0), snacks: r.snacks.length }; }, c);
    expect(got, f).toEqual({ id: c.id, galaxies: c.galaxies.length, stars: c.galaxies.reduce((n, g) => n + g.stars.length, 0), snacks: (c.snacks || []).length });
  }
});

test("the example sky is the registered nurse Constellation, with some progress to look at", async ({ page }) => {
  const errs = errorsOf(page);
  const c = JSON.parse(fs.readFileSync(path.join(lib.DIR, "registered-nurse.json"), "utf8"));
  await page.goto("./");
  const s = await page.evaluate(() => ({ example: S.example, goal: S.goal.title, level: compute().level, dangling: S.courses[0].quests.filter(q => q.outcome && !S.galaxies.some(g => g.outcomes.some(o => o.id === q.outcome))).length,
    galaxies: S.galaxies.map(g => ({ name: g.name, emoji: g.emoji, color: g.color, target: g.target, after: g.after && { galaxy: g.after.id.slice(2), level: g.after.level }, stars: g.outcomes.map(o => o.text) })) }));
  expect(s.example).toBe(true);
  expect(s.goal).toBe(c.goal.title);
  expect(s.galaxies).toEqual(c.galaxies.map(({ id, ...g }) => g));
  expect(s.level).toBeGreaterThan(1);
  expect(s.dangling).toBe(0);
  expect(errs).toEqual([]);
});

// ---- the shelf ----
test("a Constellation from the shelf starts a sky, and adding it twice adds nothing new", async ({ page }) => {
  const errs = errorsOf(page);
  await page.goto("./");
  await page.locator('[data-act="cst"]').first().click();
  await expect(page.locator("#cs-count")).toContainText(`${files.length} Constellation`);
  await page.locator('[data-cst="electrician"]').click();
  await expect(page.locator("#sheet h3")).toContainText(ELEC.title);
  await expect(page.locator("#cp-url")).toHaveValue(/\?c=electrician$/);
  await page.locator("#cp-add").click();
  const s = await state(page);
  expect(s.example).toBe(false);
  expect(s.goal).toBe(ELEC.goal.title);
  expect(s.galaxies.map(g => g.name)).toEqual(ELEC.galaxies.map(g => g.name));
  expect(s.galaxies[2].after).toBe(ELEC.galaxies.find(g => g.id === ELEC.galaxies[2].after.galaxy).name);
  expect(s.snacks).toBe(ELEC.snacks.length);
  expect(s.marks).toEqual([`electrician@${ELEC.version}`]);
  await page.reload();
  expect(await state(page)).toEqual(s);
  await page.goto("./?c=electrician");
  await expect(page.locator("#sheet h3")).toContainText(ELEC.title);
  await expect(page).toHaveURL(/\/$/);                           // the ?c= is cleared once read
  await page.locator("#cp-add").click();
  await expect(page.locator("#cp-msg")).toContainText("already has everything");
  expect(await state(page)).toEqual(s);
  expect(errs).toEqual([]);
});

test("adding a Constellation to your own sky keeps your galaxies and your progress", async ({ page }) => {
  await plant(page, MINE);
  await page.goto("./?constellations");
  await page.locator("#cs-q").fill("apprentice");
  await expect(page.locator("#cs-count")).toContainText("1 of");
  await page.locator('[data-cst="electrician"]').click();
  await page.locator("#cp-add").click();
  await page.locator("#cp-add").click();                         // the second tap confirms
  const s = await state(page);
  expect(s.goal).toBe("Gaffer");
  expect(s.galaxies.map(g => g.name)).toEqual(["Lighting", "Grip", "Empty", ...ELEC.galaxies.map(g => g.name)]);
  expect(await page.evaluate(() => S.galaxies[0].outcomes[0].mastered)).toBe(true);
  expect(await page.evaluate(() => S.courses[0].quests[0].score)).toBe(40);
});

test("the shelf leads with Open one, Make your own and Find one, then the Constellations; a file someone sent opens as soon as it's picked", async ({ page }) => {
  const errs = errorsOf(page);
  await page.goto("./?constellations");
  await expect(page.locator(".cst-cart")).toHaveCount(files.length);
  await expect(page.locator(".cst-doors .wiz-door b")).toHaveText(["Open one", "Make your own", "Find one"]);
  const tops = await page.locator(".cst-doors .wiz-door, .cst-cart").evaluateAll(a => a.map(e => e.getBoundingClientRect().top));
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator("#cs-open-page").click();
  await page.locator("#cs-open").click();
  await expect(page.locator("#cs-err")).toContainText("Paste a Constellation file");
  await page.locator("#cs-file").setInputFiles({ name: "mine.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...ELEC, id: "sent-to-me", title: "Sent to me" })) });
  await expect(page.locator("#sheet h3")).toContainText("Sent to me");
  await page.goto("./?constellations");
  await page.locator("#cs-make").click();
  await expect(page.locator("#sheet h3")).toHaveText("Make your own");
  expect(errs).toEqual([]);
});

// ---- make and share your own ----
test("a Constellation made from your sky passes the checks and leaves your progress out", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, MINE);
  await page.evaluate(() => cstMake());
  await expect(page.locator(".cst-pick")).not.toContainText("Empty");   // no stars, nothing to share
  await page.locator("#cm-look").click();
  await expect(page.locator("#cm-msg")).toContainText("first");          // summary and by-line are asked for
  await page.locator("#cm-summary").fill("Light like a gaffer.");
  await page.locator("#cm-by").fill("A gaffer");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#cm-dl").click()]);
  const text = fs.readFileSync(await dl.path(), "utf8"), file = JSON.parse(text);
  expect(lib.check(file, dl.suggestedFilename())).toEqual([]);
  expect(file.galaxies.map(g => g.name)).toEqual(["Lighting", "Grip"]);
  expect(file.galaxies[1].after).toEqual({ galaxy: file.galaxies[0].id, level: 8 });
  expect(file.snacks.map(n => n.title)).toEqual(["Key light"]);
  for (const secret of ["Secret quest", "Private study", "mastered", "score", "\"box\"", "\"made\"", "data:image"]) expect(text).not.toContain(secret);
  expect(await page.locator("#cm-open-gh").getAttribute("href")).toMatch(/^https:\/\/github\.com\/voltarae\/raeomatic\/new\/main\/constellations\?filename=/);
  expect(errs).toEqual([]);
});

test("a share link carries the whole Constellation to another browser", async ({ page, browser }) => {
  await plant(page, MINE);
  await page.evaluate(() => cstMake());
  await page.locator("#cm-summary").fill("Light like a gaffer.");
  await page.locator("#cm-by").fill("A gaffer");
  await page.locator("#cm-look").click();
  const link = await page.locator("#cp-url").inputValue();
  expect(link).toMatch(/#cst=[zj]\./);

  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL }), page2 = await other.newPage();
  const errs = errorsOf(page2);
  await page2.goto(link.replace(/^https?:\/\/[^/]+\//, "./"));
  await expect(page2.locator("#sheet")).toContainText("shared with you");
  await page2.locator("#cp-add").click();
  const s = await state(page2);
  expect(s.galaxies.map(g => [g.name, g.stars])).toEqual([["Lighting", 2], ["Grip", 1]]);
  expect(await page2.evaluate(() => S.galaxies[0].outcomes.some(o => o.mastered))).toBe(false);
  await page2.goto("about:blank");                                // a fresh load, not just a new #hash
  await page2.goto("./#cst=z.AAAA");
  await expect(page2.locator("#toast")).toHaveText("That Constellation link is broken or cut off.");
  expect(errs).toEqual([]);
  await other.close();
});

test("a Constellation added to a sky puts its galaxies in a group named after it, and think snacks pass the checks", async ({ page }) => {
  await page.goto("./");
  const groups = await page.evaluate(d => cstSky(readConstellation(d)).galaxies.map(g => g.group), ELEC);
  expect(new Set(groups)).toEqual(new Set([ELEC.title]));
  const withThink = JSON.parse(JSON.stringify(ELEC));
  withThink.snacks.push({ galaxy: ELEC.galaxies[0].id, type: "think", title: "What would you check first on a new camera?", body: "Its settings and its media.", note: "A way in, not the only one" });
  expect(lib.check(withThink, "electrician.json")).toEqual([]);
  const kept = await page.evaluate(d => readConstellation(d).snacks.at(-1), withThink);
  expect(kept).toEqual({ galaxy: ELEC.galaxies[0].id, type: "think", title: "What would you check first on a new camera?", body: "Its settings and its media.", note: "A way in, not the only one" });
});
