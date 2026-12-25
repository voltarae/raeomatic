// Raeomatic in a real browser. Each test gets a fresh browser profile, so it starts on the example sky.
const { test, expect } = require("@playwright/test");
const fs = require("fs"), path = require("path");
const { serve, ROOT } = require("./serve.js");

// ---- helpers ----
const errorsOf = page => { const errs = []; page.on("pageerror", e => errs.push(String(e))); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); }); return errs; };
// A banner ("Level 2!") covers the tabs for a moment after progress; wait it out, then tap the tab.
const tab = async (page, name) => { await page.locator("#banner").waitFor({ state: "hidden", timeout: 10000 }); await page.locator(`.views [data-view="${name}"]`).click({ timeout: 10000 }); };
// What the game holds, with ids turned into names so the tests read plainly.
const sky = page => page.evaluate(() => {
  const gname = id => (S.galaxies.find(g => g.id === id) || {}).name, r = compute();
  return { example: S.example, goal: S.goal.title,
    galaxies: S.galaxies.map(g => ({ name: g.name, target: g.target, after: g.after ? `${gname(g.after.id)} ${g.after.level}` : null,
      stars: g.outcomes.map(o => o.text + (o.mastered ? " ✓" : "")), xp: Math.round(r.gx[g.id].xp) })),
    classes: S.courses.map(c => ({ name: c.name, feeds: (c.galaxies || []).map(gname),
      quests: c.quests.map(q => ({ title: q.title, score: q.score, due: q.due, points: q.max, star: q.outcome ? (outcomeById(q.outcome)[1] || {}).text : null })) })),
    study: S.study.length };
});
// Put a sky straight into the browser's storage, as if it had been played there before.
const plant = async (page, data) => { await page.goto("./"); await page.evaluate(d => localStorage.setItem("goal-galaxy-v1", JSON.stringify(d)), data); await page.reload(); };

const MINE = { goalGalaxy: 1, v: 1, goal: { title: "Gaffer", why: "Light features" },
  galaxies: [
    { id: "g-light", name: "Lighting", emoji: "💡", color: "Orange", target: 45, after: null, outcomes: [{ id: "o-1", text: "Light a face", mastered: false }, { id: "o-2", text: "Do power math", mastered: false }] },
    { id: "g-grip", name: "Grip", emoji: "🧰", color: "Teal", target: 30, after: { id: "g-light", level: 8 }, outcomes: [{ id: "o-3", text: "Flag a light", mastered: false }] }],
  courses: [{ id: "c-1", name: "Stage 1", code: "S1", galaxies: ["g-light"], categories: [],
    quests: [{ id: "q-1", title: "Light one face five ways", category: "", due: null, points: 50, outcome: "o-1" }, { id: "q-2", title: "Read the handbook", category: "", due: null, points: 50, outcome: null }] }],
  study: [] };
// A newer copy of the same sky from somewhere else: one more star, one more quest, due dates, and a new galaxy.
const THEIRS = { goalGalaxy: 1, v: 1, goal: { title: "Someone else's goal", why: "" },
  galaxies: [
    { id: "g-light", name: "Lighting", emoji: "💡", color: "Orange", target: 99, after: null, outcomes: [{ id: "o-1", text: "Light a face" }, { id: "o-2", text: "Do power math" }, { id: "o-9", text: "Rig a book light" }] },
    { id: "g-color", name: "Color", emoji: "🎨", color: "Pink", target: 40, after: { id: "g-light", level: 5 }, outcomes: [{ id: "o-10", text: "Read a waveform" }] }],
  courses: [{ id: "c-1", name: "Stage 1", code: "S1", galaxies: ["g-light", "g-color"], categories: [],
    quests: [{ id: "q-1", title: "Light one face five ways", category: "", due: "2027-02-01", points: 50, outcome: "o-1" },
             { id: "q-2", title: "Read the handbook", category: "", due: "2027-03-01", points: 50, outcome: null },
             { id: "q-3", title: "Grade a chart", category: "", due: "2027-04-01", points: 50, outcome: "o-10" }] }],
  study: [] };

const WORKSHEET = `GOAL GALAXY WORKSHEET
GOAL: Gaffer
WHY: I want to light features
# a note line, skipped
GALAXY: Lighting
EMOJI: 💡
TARGET: 45
OPENS AFTER:
STARS:
- Light a subject with three-point lighting
- Do power math safely
1. Rig a book light

GALAXY: Grip
TARGET: 30
OPENS AFTER: lighting 8
STARS:
Flag a light without spill
-

CLASS: Stage 1
CODE: G1
FEEDS: Lighting, Grip
QUESTS:
- Light one face five ways | 20 | 2027-01-15 | do power math safely
- Read the handbook
`;

// ---- the game ----
test("opens on the example sky with nothing broken", async ({ page }) => {
  const errs = errorsOf(page);
  await page.goto("./");
  await expect(page.locator(".views .tab")).toHaveText(["🏠Home", "🌌Sky", "🤖Starla", "📚Classes", "📖Study", "🏆Reports", "🛠️Build", "💾Save"]);
  const s = await sky(page);
  expect(s.example).toBe(true);
  expect(s.galaxies.length).toBeGreaterThan(2);
  await tab(page, "orbit"); await tab(page, "classes"); await tab(page, "study"); await tab(page, "sky");
  await page.locator("g[data-g]").first().click();
  await expect(page.locator(".sheet-card")).toContainText("Stars: learning outcomes", { ignoreCase: true });
  expect(errs).toEqual([]);
});

test("a scored quest lights its star's galaxy, and a full class is worth 1,000 XP", async ({ page }) => {
  await plant(page, MINE);
  expect((await sky(page)).galaxies.map(g => g.xp)).toEqual([0, 0]);
  await page.evaluate(() => { const q = S.courses[0].quests[0]; q.score = q.max; q.done = true; commit(); });
  expect((await sky(page)).galaxies.map(g => g.xp)).toEqual([500, 0]);       // half the class's points, sent to its star in Lighting
  await page.evaluate(() => { const q = S.courses[0].quests[1]; q.score = q.max; q.done = true; commit(); });
  expect((await sky(page)).galaxies.map(g => g.xp)).toEqual([1000, 0]);
});

test("the sky is still there after a reload", async ({ page }) => {
  await plant(page, MINE);
  await page.evaluate(() => { S.courses[0].quests[0].score = 40; S.galaxies[0].outcomes[1].mastered = true; commit(); });
  const before = await sky(page);
  await page.reload();
  expect(await sky(page)).toEqual(before);
  expect(before.classes[0].quests[0].score).toBe(40);
});

// ---- Build (the page once called Guide): AI answers and worksheets ----
test("Build shows the AI prompt and a worksheet to fill in", async ({ page }) => {
  await page.goto("./");
  await tab(page, "guide");
  await expect(page.locator("#gd-prompt")).toContainText("MY GOAL:");
  await expect(page.locator("#gd-go")).toHaveText("Open in my sky");
  await page.getByText("Fill in a worksheet by hand").click();
  await page.locator("#gd-ws-here").click();
  await expect(page.locator("#gd-text")).toHaveValue(/^GOAL GALAXY WORKSHEET/);
  await page.locator("#gd-go").click();                                     // a blank worksheet has nothing in it
  await expect(page.locator("#gd-msg")).toContainText("isn't a Raeomatic file or worksheet");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#gd-ws-dl").click()]);
  expect(dl.suggestedFilename()).toBe("raeomatic-worksheet.txt");
});

test("a filled-in worksheet becomes a sky", async ({ page }) => {
  const errs = errorsOf(page);
  await page.goto("./");
  await tab(page, "guide");
  await page.locator("#gd-text").fill(WORKSHEET);
  await page.locator("#gd-go").click();
  await expect(page.locator("#toast")).toHaveText("🌌 Sky opened");
  const s = await sky(page);
  expect(s.example).toBe(false);
  expect(s.goal).toBe("Gaffer");
  expect(s.galaxies.map(g => [g.name, g.target, g.after, g.stars])).toEqual([
    ["Lighting", 45, null, ["Light a subject with three-point lighting", "Do power math safely", "Rig a book light"]],
    ["Grip", 30, "Lighting 8", ["Flag a light without spill"]]]);
  expect(s.classes).toEqual([{ name: "Stage 1", feeds: ["Lighting", "Grip"], quests: [
    { title: "Light one face five ways", score: null, due: "2027-01-15", points: 20, star: "Do power math safely" },
    { title: "Read the handbook", score: null, due: null, points: 100, star: null }] }]);
  expect(errs).toEqual([]);
});

test("an AI's answer is read even with chatter and a code fence around it", async ({ page }) => {
  await plant(page, MINE);
  const answer = "Here is your sky!\n```json\n" + JSON.stringify({ goalGalaxy: 1, goal: "Editor", galaxies: [
    { name: "Cutting", emoji: "✂️", color: "Blue", target: 50, after: null, stars: ["Cut a dialogue scene"] },
    { name: "Sound", emoji: "🔊", color: "Pink", target: 30, after: { galaxy: "Cutting", level: 7 }, stars: ["Build a track from silence"] }],
    classes: [{ name: "Stage A", code: "A", galaxies: ["Sound"], categories: [{ name: "Drills", weight: 100 }],
      quests: [{ title: "Rebuild a scene's sound", category: "Drills", due: null, points: 30, star: "build a track from silence" }] }] }, null, 1) + "\n```\nGood luck!";
  await tab(page, "guide");
  await expect(page.locator("#gd-go")).toHaveText("Add to my sky");
  await page.locator("#gd-text").fill(answer);
  await page.locator("#gd-go").click();
  await expect(page.locator("#gd-msg")).toContainText("This adds 2 galaxies, 2 stars, 1 class, 1 quest to your sky");
  await page.locator("#gd-text").pressSequentially(" ");                    // editing the box takes back the first tap
  await expect(page.locator("#gd-go")).toHaveText("Add to my sky");
  await page.locator("#gd-go").click(); await page.locator("#gd-go").click();
  const s = await sky(page);
  expect(s.goal).toBe("Gaffer");                                            // my goal stays mine
  expect(s.galaxies.map(g => [g.name, g.after])).toEqual([["Lighting", null], ["Grip", "Lighting 8"], ["Cutting", null], ["Sound", "Cutting 7"]]);
  expect(s.classes[1]).toEqual({ name: "Stage A", feeds: ["Sound"], quests: [{ title: "Rebuild a scene's sound", score: null, due: null, points: 30, star: "Build a track from silence" }] });
});

// ---- Save: add, open, back up ----
test("Add to my sky adds only what's missing and keeps my progress", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, MINE);
  await page.evaluate(() => { const q = S.courses[0].quests[0]; q.score = 45; q.done = true; S.galaxies[0].outcomes[0].mastered = true; commit(); });
  await tab(page, "file");
  await page.locator("#x-add").click();                                     // the box holds my own sky: nothing to add
  await expect(page.locator("#x-err")).toContainText("already has everything");
  await page.locator("#x-text").fill(JSON.stringify(THEIRS));
  await page.locator("#x-add").click();
  await expect(page.locator("#x-err")).toHaveText("This adds 1 galaxy, 2 stars, 1 quest, 2 due dates to your sky. Nothing you have is removed or overwritten.");
  await expect(page.locator("#x-add")).toHaveText("Tap again to add");
  expect((await sky(page)).galaxies.length).toBe(2);                         // nothing yet
  await page.locator("#x-add").click();
  await expect(page.locator("#toast")).toContainText("Added 1 galaxy, 2 stars, 1 quest, 2 due dates");
  const s = await sky(page);
  expect(s.goal).toBe("Gaffer");
  expect(s.galaxies.map(g => [g.name, g.target, g.after, g.stars])).toEqual([
    ["Lighting", 45, null, ["Light a face ✓", "Do power math", "Rig a book light"]],
    ["Grip", 30, "Lighting 8", ["Flag a light"]],
    ["Color", 40, "Lighting 5", ["Read a waveform"]]]);
  expect(s.classes[0].feeds).toEqual(["Lighting", "Color"]);
  expect(s.classes[0].quests).toEqual([
    { title: "Light one face five ways", score: 45, due: "2027-02-01", points: 50, star: "Light a face" },
    { title: "Read the handbook", score: null, due: "2027-03-01", points: 50, star: null },
    { title: "Grade a chart", score: null, due: "2027-04-01", points: 50, star: "Read a waveform" }]);
  // a second time, the same file has nothing left to give
  await tab(page, "file");
  await page.locator("#x-text").fill(JSON.stringify(THEIRS));
  await page.locator("#x-add").click();
  await expect(page.locator("#x-err")).toContainText("already has everything");
  expect(errs).toEqual([]);
});

test("a due date I set is never changed by Add to my sky", async ({ page }) => {
  await plant(page, MINE);
  await page.evaluate(() => { S.courses[0].quests[0].due = "2026-12-25"; commit(); });
  await tab(page, "file");
  await page.locator("#x-text").fill(JSON.stringify(THEIRS));
  await page.locator("#x-add").click(); await page.locator("#x-add").click();
  expect((await sky(page)).classes[0].quests.map(q => q.due)).toEqual(["2026-12-25", "2027-03-01", "2027-04-01"]);
});

test("Open this file replaces my sky only after a second tap; a class file just adds a class", async ({ page }) => {
  await plant(page, MINE);
  await tab(page, "file");
  await page.locator("#x-text").fill(JSON.stringify({ name: "Camera 1", code: "CIN 1", quests: [{ title: "Quiz 1", points: 20 }] }));
  await page.locator("#x-open").click();
  let s = await sky(page);
  expect(s.classes.map(c => c.name)).toEqual(["Stage 1", "Camera 1"]);
  expect(s.galaxies.length).toBe(2);
  await tab(page, "file");
  await page.locator("#x-text").fill(JSON.stringify(THEIRS));
  await page.locator("#x-open").click();
  await expect(page.locator("#x-open")).toHaveText("Tap again: this replaces your sky");
  expect((await sky(page)).goal).toBe("Gaffer");
  await page.locator("#x-open").click();
  s = await sky(page);
  expect(s.goal).toBe("Someone else's goal");
  expect(s.galaxies.map(g => g.name)).toEqual(["Lighting", "Color"]);
  await tab(page, "file");
  await page.locator("#x-text").fill("hello");
  await page.locator("#x-open").click();
  await expect(page.locator("#x-err")).toContainText("isn't a Raeomatic file");
});

test("a downloaded backup brings the whole sky back in another browser", async ({ page, browser }) => {
  await plant(page, MINE);
  await page.evaluate(() => { const q = S.courses[0].quests[0]; q.score = 45; q.done = true; q.due = "2027-01-10"; S.galaxies[1].outcomes[0].mastered = true;
    S.study.push({ id: "s-1", title: "Lighting workshop", date: "2026-11-01", kind: "workshop", hours: 3, galaxy: "g-light", outcome: "o-2", note: "" }); commit(); });
  const mine = await sky(page);
  await tab(page, "file");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator("#x-dl").click()]);
  expect(dl.suggestedFilename()).toMatch(/^raeomatic-\d{4}-\d{2}-\d{2}\.json$/);
  const file = fs.readFileSync(await dl.path(), "utf8");
  expect(JSON.parse(file).goalGalaxy).toBe(1);

  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL }), page2 = await other.newPage();
  await page2.goto("./");
  await tab(page2, "file");
  await page2.locator("#x-file").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(file) });
  await expect(page2.locator("#x-text")).toHaveValue(file);
  await page2.locator("#x-open").click();
  await expect(page2.locator("#toast")).toHaveText("🌌 Sky opened");
  expect(await sky(page2)).toEqual(mine);
  await page2.reload();                                                     // and it's kept in that browser too
  expect(await sky(page2)).toEqual(mine);
  await other.close();
});

// ---- offline and home screen ----
test("opens with no connection after the first visit, sky and all", async ({ browser }) => {
  const server = await serve(0), url = `http://127.0.0.1:${server.address().port}/`;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage();
  const errs = []; page.on("pageerror", e => errs.push(String(e)));
  await page.goto(url);
  await page.evaluate(d => localStorage.setItem("goal-galaxy-v1", JSON.stringify(d)), MINE);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await new Promise(done => { server.closeAllConnections(); server.close(done); });   // the site is gone
  await page.reload();
  await expect(page.locator(".views .tab")).toHaveCount(8);
  expect((await sky(page)).goal).toBe("Gaffer");
  expect(await page.evaluate(() => fetch("fonts/bebas-neue-latin-400-normal.woff2").then(r => r.ok))).toBe(true);
  expect(await page.evaluate(() => fetch("manifest.webmanifest").then(r => r.json()).then(m => m.name))).toBe("Raeomatic");
  expect(errs).toEqual([]);
  await ctx.close();
});

test("can be put on a home screen: manifest, icons, and everything the offline copy keeps", async ({ page }) => {
  await page.goto("./");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, href), "utf8"));
  expect(manifest).toMatchObject({ name: "Raeomatic", start_url: "./", scope: "./", display: "standalone" });
  // the name: Rae-o-matic in the logo, Raeomatic everywhere else
  await expect(page).toHaveTitle("Raeomatic");
  await expect(page.locator(".hero h1")).toHaveText("Rae-o-matic");
  const size = file => { const b = fs.readFileSync(path.join(ROOT, file)); expect(b.subarray(1, 4).toString()).toBe("PNG"); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
  for (const icon of manifest.icons) expect(size(icon.src)).toBe(icon.sizes);
  expect(manifest.icons.map(i => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(manifest.icons.some(i => i.purpose === "maskable")).toBe(true);
  expect(size(await page.locator('link[rel="apple-touch-icon"]').getAttribute("href"))).toBe("180x180");
  // every file sw.js promises to keep exists, and every font and icon in the repo is on its list
  const shell = JSON.parse(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8").match(/const SHELL = (\[[\s\S]*?\]);/)[1]);
  for (const f of shell) expect(fs.existsSync(path.join(ROOT, f === "./" ? "index.html" : f)), f).toBe(true);
  for (const dir of ["fonts", "icons"]) for (const f of fs.readdirSync(path.join(ROOT, dir))) expect(shell, `${dir}/${f} is missing from SHELL in sw.js`).toContain(`${dir}/${f}`);
});

test("Save explains the backup and how to install", async ({ page }) => {
  await plant(page, MINE);
  await tab(page, "file");
  await expect(page.locator("#x-keep")).toContainText(/downloaded file/);
  await page.getByText("Use it offline, like an app").click();
  await expect(page.locator(".sheet-card")).toContainText("Add to Home Screen");
});

// ---- History and the backup reminder ----
test("History keeps a copy before the sky is added to, and brings it back", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, MINE);
  await tab(page, "file");
  await page.locator("#x-text").fill(JSON.stringify(THEIRS));
  await page.locator("#x-add").click(); await page.locator("#x-add").click();
  expect((await sky(page)).galaxies.length).toBe(3);
  await tab(page, "file");
  await page.getByText("🕓 History").click();
  const before = page.locator(".hist-row", { hasText: "Before Add to my sky" });
  await expect(before).toContainText("Gaffer · 2 galaxies · 3 stars · 1 class");
  await before.locator("[data-back]").click();
  await expect(before.locator("[data-back]")).toHaveText("Tap again: this replaces your sky");
  await before.locator("[data-back]").click();
  await expect(page.locator("#toast")).toContainText("Brought back the copy");
  const s = await sky(page);
  expect(s.galaxies.map(g => g.name)).toEqual(["Lighting", "Grip"]);
  expect(s.classes[0].quests.map(q => q.due)).toEqual([null, null]);
  await tab(page, "file");                                                  // and the sky that was replaced is in History too
  await page.getByText("🕓 History").click();
  await expect(page.locator(".hist-row", { hasText: "Before bringing back a copy" })).toContainText("3 galaxies");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator(".hist-row [data-save]").first().click()]);
  expect(JSON.parse(fs.readFileSync(await dl.path(), "utf8")).goalGalaxy).toBe(1);
  expect(errs).toEqual([]);
});

test("a sky that goes missing is put back from the newest safety copy", async ({ page }) => {
  await plant(page, MINE);
  await page.evaluate(() => { S.galaxies[0].outcomes[0].mastered = true; commit(); });      // the first change of a visit makes a copy
  await expect.poll(() => page.evaluate(() => safeAll().then(a => a.length))).toBe(1);
  await page.evaluate(() => localStorage.removeItem("goal-galaxy-v1"));
  await page.reload();
  await expect(page.locator("#toast")).toContainText("newest safety copy was put back");
  const s = await sky(page);
  expect(s.example).toBe(false);
  expect(s.galaxies[0].stars[0]).toBe("Light a face ✓");
});

test("a week without a backup shows a reminder, once a day, until there is one", async ({ page }) => {
  const daysAgo = n => new Date(Date.now() - n * 86400000).toISOString();
  await plant(page, MINE);
  await expect(page.locator("#note")).toBeEmpty();                           // a new sky isn't nagged
  await page.evaluate(m => localStorage.setItem("goal-galaxy-meta", JSON.stringify(m)), { since: daysAgo(10), changedAt: daysAgo(1) });
  await page.reload();
  await expect(page.locator("#note")).toContainText("never been backed up");
  await page.locator('#note [data-act="later"]').click();
  await expect(page.locator("#note")).toBeEmpty();
  await page.reload();
  await expect(page.locator("#note")).toBeEmpty();                           // not again today
  await page.evaluate(m => localStorage.setItem("goal-galaxy-meta", JSON.stringify(m)), { since: daysAgo(30), backupAt: daysAgo(8), backupHow: "downloaded file", changedAt: daysAgo(1) });
  await page.reload();
  await expect(page.locator("#note")).toContainText("Your last backup was 8 days ago");
  await page.locator('#note [data-view="file"]').click();
  await expect(page.locator("#x-last")).toContainText("Last backup:");
  await Promise.all([page.waitForEvent("download"), page.locator("#x-dl").click()]);
  await expect(page.locator("#x-last")).toContainText("(downloaded file)");
  await expect(page.locator("#note")).toBeEmpty();
});

// ---- Raeomatic account (raeomatic.com is played by the test) ----
// One pretend account shared by every browser in a test: the connect page sends the browser straight back
// with a device pass, and the saves API keeps each sky with a version number, like the real one.
function pretendAccount(){
  const a = { skies: {}, next: 1, signedOut: false, saves: 0, calls: [], devices: [] };
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
  const json = (route, body, status = 200) => route.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(body) });
  const sum = s => ({ id: s.id, title: s.title, rev: s.rev, updated: s.updated, device: s.device, orbit: (s.data.orbit || {}).name || "", galaxies: (s.data.galaxies || []).length, snacks: (s.data.snacks || []).length });
  a.put = (title, data, device = "") => { const id = a.next++; a.skies[id] = { id, title, rev: 1, updated: 1795800000 + a.next, device, data }; return id; };
  a.attach = async ctx => {
    await ctx.route("https://raeomatic.com/**", async route => {
      const req = route.request(), url = new URL(req.url()), m = req.method();
      const p = (url.searchParams.get("rest_route") || "").replace("/starmatic/v1/", "");
      a.calls.push(m + " " + (p || url.searchParams.get("raeo") || url.pathname));
      expect(url.pathname).toBe("/index.php");                                // works whatever the arcade's permalink setting is
      if (url.searchParams.get("raeo") === "skylink"){
        a.devices.push(url.searchParams.get("device"));
        const ret = url.searchParams.get("return"); expect(ret).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
        return route.fulfill({ status: 303, headers: { location: `${ret}#stm_token=7.ab12cd34.${"f".repeat(48)}&stm_state=${url.searchParams.get("state")}&stm_name=Robin` } });
      }
      if (m === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      if (a.signedOut || req.headers()["x-starmatic-token"] !== `7.ab12cd34.${"f".repeat(48)}`) return json(route, { message: "Log in" }, 401);
      const id = +((p.match(/^skies\/(\d+)/) || [])[1] || 0), s = a.skies[id];
      if (p === "me") return json(route, { name: "Robin", skies: Object.values(a.skies).map(sum) });
      if (p === "skies" && m === "POST"){ const b = req.postDataJSON(); const nid = a.put(b.title, b.data, "iPad"); a.saves++; return json(route, { ...sum(a.skies[nid]), data: b.data }, 201); }
      if (id && !s) return json(route, { message: "That sky isn't in your account." }, 404);
      if (id && m === "GET") return json(route, url.searchParams.get("meta") ? sum(s) : { ...sum(s), data: s.data });
      if (id && m === "PUT"){ const b = req.postDataJSON();
        if (b.base !== s.rev) return json(route, { code: "stm_clash", sky: { ...sum(s), data: s.data } }, 409);
        Object.assign(s, { rev: s.rev + 1, data: b.data, updated: s.updated + 60, device: "this device" }); a.saves++; return json(route, sum(s)); }
      return json(route, { message: "unexpected" }, 400);
    });
  };
  a.only = () => Object.values(a.skies)[0];
  return a;
}
const connect = async page => { await tab(page, "file"); await page.locator("#x-acct-box summary").click(); await page.locator('#x-acct [data-a="connect"]').click(); };

test("Raeomatic account: offered in Save, and nothing goes to the arcade until the player connects", async ({ page }) => {
  const calls = []; page.on("request", r => { if (/voltarae\.com/.test(new URL(r.url()).hostname)) calls.push(r.url()); });
  await plant(page, MINE);
  await tab(page, "file");
  await expect(page.locator(".sheet-card")).toContainText("Raeomatic account");
  await page.locator("#x-acct-box summary").click();
  await expect(page.locator("#x-acct")).toContainText("Keep your skies in your Raeomatic account. It's free");
  await expect(page.locator('#x-acct [data-a="connect"]')).toHaveText("Connect my account");
  await page.evaluate(() => { S.galaxies[0].outcomes[0].mastered = true; commit(); });
  await page.waitForTimeout(500);
  expect(calls).toEqual([]);
});

test("Raeomatic account: connect, the sky goes up and saves by itself, and a signed-out device says so", async ({ context, page }) => {
  const errs = []; page.on("pageerror", e => errs.push(String(e)));
  const acct = pretendAccount(); await acct.attach(context);
  await plant(page, MINE);
  expect(acct.calls).toEqual([]);
  await connect(page);
  await expect(page.locator("#x-acct")).toContainText("Connected as Robin. This device saves to “Gaffer”");   // back from the arcade, Save is open, the sky has gone up
  expect(new URL(page.url()).hash).toBe("");
  expect(acct.devices[0]).toMatch(/, /);                                     // the account page will name this device
  expect(acct.only().data.goal.title).toBe("Gaffer");
  await expect(page.locator("#x-last")).toContainText("(Raeomatic account)");
  await page.locator('.sheet-card [data-close]').click();
  await page.evaluate(() => { S.galaxies[0].outcomes[0].mastered = true; commit(); });      // a change is sent a few seconds later
  await expect.poll(() => acct.only().data.galaxies[0].outcomes[0].mastered, { timeout: 10000 }).toBe(true);
  acct.signedOut = true;                                                     // signed out from the account page
  await page.evaluate(() => { S.galaxies[0].outcomes[1].mastered = true; commit(); });
  await expect(page.locator("#note")).toContainText("signed out of your Raeomatic account", { timeout: 10000 });
  expect(acct.only().data.galaxies[0].outcomes[1].mastered).toBe(false);
  acct.signedOut = false;
  await page.locator('#note [data-act="acct-connect"]').click();             // Connect again goes to the arcade and comes back
  await expect(page.locator("#x-acct")).toContainText("Connected as Robin");
  await page.locator('#x-acct [data-a="save"]').click();
  await expect.poll(() => acct.only().data.galaxies[0].outcomes[1].mastered).toBe(true);
  await page.locator('#x-acct [data-a="off"]').click(); await page.locator('#x-acct [data-a="off"]').click();
  await expect(page.locator("#x-acct")).toContainText("Connect my account");
  expect(errs).toEqual([]);
});

test("offline: changes save on the device and go to the Raeomatic account when the connection is back", async ({ context, page }) => {
  const errs = []; page.on("pageerror", e => errs.push(String(e)));
  const acct = pretendAccount(); await acct.attach(context);
  await plant(page, MINE);
  await connect(page);
  await expect(page.locator("#x-acct")).toContainText("Connected as Robin");
  await page.locator('.sheet-card [data-close]').click();
  const saves = acct.saves;
  await context.setOffline(true);
  await expect(page.locator("#toast")).toContainText("Offline");
  await page.evaluate(() => { S.galaxies[0].outcomes[0].mastered = true; commit(); });
  await expect(page.locator("#note")).toContainText("You're offline. Everything is saved on this device, and your latest changes go to your Raeomatic account");
  await page.waitForTimeout(4500);
  expect(acct.saves).toBe(saves);                                            // nothing tried while offline
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("goal-galaxy-v1")).galaxies[0].outcomes[0].mastered)).toBe(true);     // but it's kept on the device
  await context.setOffline(false);
  await expect.poll(() => acct.only().data.galaxies[0].outcomes[0].mastered, { timeout: 10000 }).toBe(true);
  await expect(page.locator("#note")).not.toContainText("offline");
  expect(errs).toEqual([]);
});

test("Raeomatic account: a second device opens the sky, and neither device overwrites the other", async ({ browser }) => {
  const acct = pretendAccount(), base = test.info().project.use.baseURL;
  const one = await browser.newContext({ baseURL: base, viewport: { width: 390, height: 844 } }), two = await browser.newContext({ baseURL: base, viewport: { width: 390, height: 844 } });
  await acct.attach(one); await acct.attach(two);
  const p1 = await one.newPage(), p2 = await two.newPage();
  // the iPad saves its sky to the account
  await plant(p1, MINE); await connect(p1);
  await expect(p1.locator("#x-acct")).toContainText("This device saves to “Gaffer”");
  // the iMac has no sky yet: it's offered the account's skies
  await p2.goto("./"); await connect(p2);
  await expect(p2.locator("#x-acct")).toContainText("Your account has 1 sky");
  await p2.locator('#x-acct [data-a^="open:"]').click();
  await expect(p2.locator("#toast")).toContainText("Opened “Gaffer” from your account");
  expect((await sky(p2)).galaxies.map(g => g.name)).toEqual(["Lighting", "Grip"]);
  // the iMac adds a star, and it goes up
  await p2.evaluate(() => { S.galaxies[1].outcomes.push({ id: "o-new", text: "Rig a flag on a C-stand", mastered: false }); commit(); });
  await expect.poll(() => acct.only().data.galaxies[1].outcomes.length, { timeout: 10000 }).toBe(2);
  const saves = acct.saves;
  // back on the iPad, which hasn't seen that: a change there must not overwrite the iMac's work
  await p1.locator('.sheet-card [data-close]').click();
  await p1.evaluate(() => { S.galaxies[0].outcomes[0].mastered = true; commit(); });
  await expect(p1.locator("#note")).toContainText("newer copy of this sky", { timeout: 10000 });
  expect(acct.saves).toBe(saves);
  await p1.locator('#note [data-view="file"]').click();
  await expect(p1.locator("#x-acct")).toContainText("this device hasn't opened");
  await p1.locator('#x-acct [data-a="add"]').click();                         // take the iMac's star, keep the iPad's progress, send the result up
  await expect(p1.locator("#toast")).toContainText("Added 1 star");
  const s = await sky(p1);
  expect(s.galaxies[0].stars[0]).toBe("Light a face ✓");
  expect(s.galaxies[1].stars).toEqual(["Flag a light", "Rig a flag on a C-stand"]);
  await expect.poll(() => acct.only().data.galaxies[0].outcomes[0].mastered).toBe(true);
  expect(acct.only().data.galaxies[1].outcomes.length).toBe(2);
  // and the copy the iPad had before is in its History
  await tab(p1, "file"); await p1.getByText("🕓 History").click();
  await expect(p1.locator(".hist-row", { hasText: "Before adding your account's copy" })).toHaveCount(1);
  await one.close(); await two.close();
});

test("Raeomatic account: Play on the account page opens that sky, connecting first if needed", async ({ context, page }) => {
  const errs = []; page.on("pageerror", e => errs.push(String(e)));
  const acct = pretendAccount(); await acct.attach(context);
  const spanish = acct.put("Spanish", { goalGalaxy: 1, goal: { title: "Speak Spanish", why: "" }, galaxies: [{ id: "g-es", name: "Verbs", emoji: "🗣️", color: "Teal", target: 40, outcomes: [] }], courses: [], study: [], snacks: [], orbit: { name: "Luna", xp: 10 } });
  await plant(page, MINE);
  await page.goto("./?stm_sky=" + spanish);                                  // not connected here: connects, then opens Spanish
  await expect(page.locator("#toast")).toContainText("Opened “Spanish” from your account");
  expect(new URL(page.url()).search).toBe("");
  expect((await sky(page)).goal).toBe("Speak Spanish");
  await expect(page.locator('.views [data-view="orbit"]')).toContainText("Luna");     // her name came along
  // the sky that was on this device is kept in History
  await tab(page, "file"); await page.getByText("🕓 History").click();
  await expect(page.locator(".hist-row", { hasText: "Before opening a sky from your account" })).toHaveCount(1);
  expect(errs).toEqual([]);
});

// ---- Starla, the star bot ----
// MINE with a few snacks, the kind of thing a player feeds Starla.
const TERMS = { "Key light": "The main light on a subject", "Fill light": "A softer light that fills the shadows", "Back light": "A light behind the subject that separates it",
  "Bounce": "Light reflected off a card or wall", "Flag": "A black card that blocks light", "Gel": "Colored film over a light" };
const FED = { ...MINE, snacks: Object.entries(TERMS).map(([title, body], i) => ({ id: "s-" + i, type: "term", galaxy: "g-light", title, body })) };
const tutorXp = page => page.evaluate(() => S.study.filter(e => e.kind === "tutor").reduce((n, e) => n + e.xp, 0));
// Answers whatever Starla is asking right now, right or wrong.
async function answer(page, right = true){
  const q = (await page.locator("#orb-quiz .qq").textContent()).match(/What does (.+) mean\?/)[1];
  const opts = page.locator("#orb-quiz [data-oi]");
  const pick = right ? opts.filter({ hasText: TERMS[q] }) : opts.filter({ hasNotText: TERMS[q] }).first();
  await pick.click();
}

test("Starla: snacks are fed from notes, filed under a galaxy, and kept in the sky", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, MINE);
  await expect(page.locator(".orb-stage.mini")).toContainText("work on the star Light a face");
  await page.locator(".orb-stage.mini [data-orb=talk]").click();
  await expect(page.locator(".orb-stage.mini")).toContainText("Feed me a snack");
  await tab(page, "orbit");
  await page.locator("[data-orbtab=feed]").click();
  // a term
  await page.locator("[data-otype=term]").click();
  await page.locator("#o-gal").selectOption({ label: "💡 Lighting" });
  await page.locator("#o-title").fill("Key light");
  await page.locator("#o-body").fill("The main light on a subject");
  await page.locator("#o-feed").click();
  await expect(page.locator("#o-err")).toContainText("Fed!");
  // pasted numbered notes become steps
  await page.locator("[data-otype=list]").click();
  await page.locator("#o-title").fill("Three-point lighting");
  await page.locator("#o-body").focus();
  await page.evaluate(() => { const b = document.querySelector("#o-body"); b.value = "1. Key light\n2. Fill light\n3. Back light"; b.dispatchEvent(new Event("paste")); });
  await expect(page.locator("[data-otype=steps]")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#o-feed").click();
  // a picture, shrunk to fit in the sky
  await page.locator("[data-otype=picture]").click();
  await page.locator("#o-title").fill("A waveform");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGNgYPj/n4GBgYGJAQoAHxcCAu5j1jUAAAAASUVORK5CYII=", "base64");
  await page.locator("#o-pic").setInputFiles({ name: "wave.png", mimeType: "image/png", buffer: png });
  await expect(page.locator("#o-prev")).toBeVisible();
  await page.locator("#o-feed").click();
  const snacks = () => page.evaluate(() => S.snacks.map(s => [s.type, (S.galaxies.find(g => g.id === s.galaxy) || {}).name, s.title, s.items || s.body || s.img.slice(0, 15)]));
  expect(await snacks()).toEqual([["term", "Lighting", "Key light", "The main light on a subject"],
    ["steps", "Lighting", "Three-point lighting", ["Key light", "Fill light", "Back light"]], ["picture", "Lighting", "A waveform", "data:image/jpeg"]]);
  await page.locator("[data-orbtab=pantry]").click();
  await expect(page.locator(".orb-snack")).toHaveCount(3);
  await page.reload();
  expect(await snacks()).toHaveLength(3);
  // they travel in the sky file: Add to my sky in another sky brings them, under the matching galaxy
  const file = await page.evaluate(() => JSON.stringify({ goalGalaxy: 1, ...S }));
  await plant(page, { ...MINE, galaxies: [{ ...MINE.galaxies[0], id: "other-id" }] });
  const n = await page.evaluate(t => { const inc = readIncoming(t).sky; return mergeSky(inc); }, file);
  expect(n.snacks).toBe(3);
  expect(await page.evaluate(() => S.snacks.every(s => s.galaxy === "other-id"))).toBe(true);
  expect(errs).toEqual([]);
});

test("Starla's daily quiz gives Starla Tutor XP to the galaxy, up to 50 a day", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, FED);
  await expect(page.locator(".orb-stage.mini")).toContainText("daily quiz");
  await page.locator(".orb-stage.mini [data-orb=daily]").click();
  await expect(page.locator("#orb-qtitle")).toHaveText("Daily quiz");
  await expect(page.locator(".orb-dots i")).toHaveCount(5);
  for (let i = 0; i < 5; i++){
    await answer(page, i !== 2);                 // one wrong
    if (i === 0){                                // the page redrawn mid-quiz (an account notice, going offline) moves on, not back
      await page.evaluate(() => render());
      await expect(page.locator(".orb-dots i").nth(1)).toHaveClass("now");
      continue;
    }
    await page.locator("#orb-next").click();
  }
  await expect(page.locator(".orb-done")).toContainText("4 / 5");
  expect(await tutorXp(page)).toBe(4 * 5 + 10);   // 5 for each right answer, and the daily bonus
  expect((await sky(page)).galaxies[0].xp).toBe(30);
  expect(await page.evaluate(() => [S.orbit.daily.days, S.orbit.daily.last === todayISO()])).toEqual([1, true]);
  // the study log shows it as its own kind, not something to edit by hand
  await tab(page, "study");
  await expect(page.locator("[data-kind=tutor]")).toContainText("+30 XP");
  await page.locator(".views [data-view=study]").click();
  // more practice keeps earning until the day's 50
  await tab(page, "orbit");
  await page.locator("[data-orbtab=quiz]").click();
  for (let i = 0; i < 6; i++){ await answer(page); await page.locator("#orb-next").click(); }
  expect(await tutorXp(page)).toBe(50);
  // and the daily quiz waits for tomorrow
  await page.locator(".orb-stage [data-orb=daily]").click();
  await expect(page.locator("#orb-quiz")).toContainText("You did today's quiz already");
  await page.reload();
  expect(await tutorXp(page)).toBe(50);
  expect(errs).toEqual([]);
});

test("Starla points out what's overdue and what's due soon", async ({ page }) => {
  const day = n => { const d = new Date(Date.now() + n * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const sky = JSON.parse(JSON.stringify(MINE));
  sky.courses[0].quests[0].due = day(-2); sky.courses[0].quests[1].due = day(3);
  await plant(page, sky);
  await expect(page.locator(".orb-stage.mini")).toContainText("Light one face five ways slipped past its date");
  await page.locator(".orb-stage.mini [data-orb=talk]").click();
  await expect(page.locator(".orb-stage.mini")).toContainText("Read the handbook is due");
});

test("Starla is the star bot's name, and the page links to its source (AGPL) and to support", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, FED);
  await expect(page.locator('.views [data-view="orbit"]')).toContainText("Starla");
  const src = page.locator('footer.foot a', { hasText: "open source (AGPL)" });
  await expect(src).toHaveAttribute("href", "https://github.com/voltarae/raeomatic");
  await expect(page.locator('footer.foot a', { hasText: "Support Raeomatic" })).toHaveAttribute("href", "https://voltarae.com/starmatic/support/");
  expect(await page.content()).not.toContain(">Orbit<");
  expect(errs).toEqual([]);
});

test("Starla: name your star bot, and the name stays with the sky", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, FED);
  await tab(page, "orbit");
  await page.locator('[data-orb="name"]').click();
  await page.locator("#on-name").fill("Nova");
  await page.locator("#on-save").click();
  await expect(page.locator("#toast")).toContainText("Say hi to Nova!");
  await expect(page.locator('.views [data-view="orbit"]')).toContainText("Nova");
  await expect(page.locator(".orb-name h3")).toContainText("Nova");
  await page.reload();
  await expect(page.locator('.views [data-view="orbit"]')).toContainText("Nova");
  const file = await page.evaluate(() => JSON.parse(JSON.stringify({ goalGalaxy: 1, ...S })));
  expect(file.orbit.name).toBe("Nova");
  // an empty name is Starla again; and "Starla Tutor XP" keeps its name either way
  await tab(page, "orbit");
  await page.locator('[data-orb="name"]').click();
  await page.locator("#on-name").fill("");
  await page.locator("#on-save").click();
  await expect(page.locator('.views [data-view="orbit"]')).toContainText("Starla");
  await expect(page.locator(".orb-stage")).toContainText("Starla Tutor XP today");
  expect(errs).toEqual([]);
});

// ---- Made for touch: a menu bar at the top, and pages instead of pop-ups ----
test("forms open as their own page, with their buttons in a bar at the top, and Back returns", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, MINE);
  // every section is one tap away, in a bar big enough for fingers that stays put while you scroll
  for (const b of await page.locator(".views .tab").all()){ const box = await b.boundingBox(); expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(44); }
  await expect(page.locator('.views [aria-current="page"]')).toHaveAttribute("data-view", "home");
  await page.evaluate(() => scrollTo(0, 1500));
  expect((await page.locator(".top").boundingBox()).y).toBeLessThan(1);
  // a galaxy opens as a page: the game steps aside, the page's heading takes focus, its buttons sit at the top
  await page.locator(".gal").first().click();
  await expect(page.locator(".top")).toBeHidden();
  await expect(page.locator(".sheet")).toHaveCount(0);                   // no pop-up layer over the game
  await expect(page.locator("#sheet-h")).toBeFocused();
  await expect(page.locator(".sheet-bar")).toContainText("Back");
  await expect(page.locator(".sheet-bar #gs-log")).toBeVisible();
  // editing: Save is up top, Delete stays at the bottom away from it, and a mistake is said right under the buttons
  await page.locator(".sheet-bar #gs-edit").click();
  await expect(page.locator(".sheet-bar #g-save")).toBeVisible();
  await expect(page.locator(".sheet-bar #g-del")).toHaveCount(0);
  await expect(page.locator(".sheet-foot #g-del")).toBeVisible();
  await page.locator("#g-name").fill("");
  await page.locator("#g-save").click();
  await expect(page.locator(".sheet-bar")).toContainText("Give the galaxy a name.");
  await page.locator("#g-name").fill("Lighting & Grip");
  await page.locator("#g-save").click();
  await expect(page.locator(".top")).toBeVisible();
  expect((await sky(page)).galaxies[0].name).toBe("Lighting & Grip");
  // Back (or Escape on a keyboard) returns to the game, where you were
  await page.locator(".gal").first().click();
  await page.locator(".sheet-bar .back").click();
  await expect(page.locator(".gal").first()).toBeFocused();
  await page.locator(".gal").first().click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#sheet")).toBeHidden();
  expect(errs).toEqual([]);
});

// ---- Starla the guide ----
test("Starla guides you: what to do now, what's coming up, and the way through your sky", async ({ page }) => {
  const errs = errorsOf(page);
  const day = n => { const d = new Date(Date.now() + n * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const s = JSON.parse(JSON.stringify(MINE));
  s.courses[0].quests[0].due = day(-2); s.courses[0].quests[1].due = day(20);
  s.galaxies.push({ id: "g-cam", name: "Camera", emoji: "🎥", color: "Blue", target: 40, after: null, outcomes: [] });
  await plant(page, s);
  await tab(page, "orbit");
  await expect(page.locator('[data-orbtab="guide"]')).toHaveAttribute("aria-selected", "true");     // the plan comes first
  const now = page.locator("#plan-now + .tasks"), next = page.locator("#plan-next + .tasks");
  await expect(now).toContainText("Light one face five ways slipped past its date");
  await expect(now).toContainText("In 💡 Lighting, work on the star Light a face");
  await expect(next).toContainText("Read the handbook is due");
  await expect(next).toContainText("Then the star Do power math");
  await expect(next).toContainText("Grip opens when Lighting reaches level 8");
  await expect(next).toContainText("your next galaxy is 🎥 Camera");
  await expect(page.locator(".psteps .pstep")).toHaveText([/Lighting.*Working on it now/s, /Camera/, /Grip.*Opens when Lighting reaches level 8/s, /Gaffer/]);
  // a step's button does the step: here, logging study on that very star
  await now.locator('[data-go^="study:"]').click();
  await expect(page.locator("#s-gal")).toHaveValue("g-light");
  await expect(page.locator("#s-star")).toHaveValue("o-1");
  await page.locator("#s-title").fill("Lit my roommate five ways");
  await page.locator("#s-save").click();
  // once the star is lit, Starla moves on to the next one
  await page.evaluate(() => { S.galaxies[0].outcomes[0].mastered = true; commit(); });
  await expect(now).toContainText("work on the star Do power math");
  // pick another galaxy to focus on: the walk-through follows, and it's kept with the sky
  await page.locator('.pstep [data-go="focus:g-cam"]').click();
  await expect(now).toContainText("🎥 Camera has no stars yet");
  expect(await page.evaluate(() => S.orbit.focus)).toBe("g-cam");
  await page.reload();
  expect(await page.evaluate(() => S.orbit.focus)).toBe("g-cam");
  // the late quest's button opens the quest itself
  await tab(page, "orbit");
  await now.locator('[data-go="quest:c-1:q-1"]').click();
  await expect(page.locator("#f-title")).toHaveValue("Light one face five ways");
  expect(errs).toEqual([]);
});

test("Starla's plan starts at the beginning for a new sky", async ({ page }) => {
  await page.goto("./");
  await page.locator('[data-act="own"]').click();
  await page.locator(".sheet-bar .back").click();                       // "Later": no goal yet
  await tab(page, "orbit");
  await expect(page.locator("#plan-now + .tasks")).toContainText("tell me your goal");
  await expect(page.locator("#plan-now + .tasks")).toContainText("Add a galaxy");
  await page.locator('#plan-now + .tasks [data-go="goal"]').click();
  await page.locator("#goal-title").fill("Colorist");
  await page.locator("#goal-save").click();
  await expect(page.locator("#plan-now + .tasks")).not.toContainText("tell me your goal");
});

// ---- Setting up a sky, step by step, with Starla ----
const SYLLABUS = `FILM 101 Intro to Cinematography
Instructor: Ms. Rivera

Learning Outcomes
Students will be able to:
- Operate a cinema camera safely
- Light a subject with three-point lighting
- Frame shots with lines, thirds and depth

Grading
Shooting assignments 50%
Quizzes 20%
Final project 30%

Schedule
Unit 1: Camera Basics (Jan 12 – Jan 30)
Unit 2: Lighting (Feb 2 – Feb 20)
Unit 3: Composition (Feb 23 – Mar 13)
Quiz 1 Camera parts Jan 23 20 pts
Lighting exercise due Feb 13 50 pts
Final project due Mar 13 100 pts
`;
const next = page => page.locator(".sheet-bar #wz-next").click();
test("a teacher sets up a course sky from a syllabus with Starla, and downloads it for students", async ({ page }) => {
  const errs = errorsOf(page);
  await page.goto("./");
  await page.locator('#note [data-act="wizard"]').click();
  await expect(page.locator(".sheet-bar .back")).toHaveText("✕ Exit");
  await expect(page.locator("#wz-say")).toContainText("Starla");
  await page.locator('[data-role="teach"]').click();
  // the syllabus: units with dates, learning outcomes, graded work and the grade breakdown are read into the draft
  await page.locator("#wz-syl").fill(SYLLABUS);
  await page.locator('[data-k="first"]').fill("2027-01-11");
  await page.locator("#wz-read").click();
  await expect(page.locator("#wz-found")).toContainText("3 units, 3 learning outcomes, 3 graded items (3 with dates) and a grade breakdown");
  await next(page);
  await expect(page.locator("#wz-goal")).toHaveValue("FILM 101 Intro to Cinematography");
  await next(page);
  await expect(page.locator(".wz-gname")).toHaveCount(3);
  await expect(page.locator('[data-k="g.0.name"]')).toHaveValue("Camera Basics");
  await expect(page.locator('[data-k="g.0.start"]')).toHaveValue("2027-01-12");
  await expect(page.locator('[data-k="g.0.end"]')).toHaveValue("2027-01-30");
  await page.locator("#wz-addg").click();
  await expect(page.locator('[data-k="g.3.name"]')).toBeFocused();
  await page.locator('[data-k="g.3.name"]').fill("Set Life");
  await page.locator('[data-wz-move="3:-1"]').click();                   // Set Life moves up before Composition
  await expect(page.locator('[data-k="g.2.name"]')).toHaveValue("Set Life");
  await next(page);
  // stars: outcomes that match a unit's name are placed for you; the rest wait for a choice
  await expect(page.locator(".wiz-lrow")).toHaveCount(3);
  await next(page);
  await expect(page.locator(".sheet-bar")).toContainText("Choose a galaxy for each learning outcome");
  await expect(page.locator(".wiz-lrow")).toHaveCount(1);                 // the two that had a galaxy went into it
  await expect(page.locator('[data-k="g.0.stars"]')).toHaveValue("Operate a cinema camera safely");
  await page.locator('[data-k="l.0.to"]').selectOption({ label: "☄️ Composition" });
  await page.locator('[data-k="g.2.stars"]').fill("Follow the call sheet\nWork safely around grip and electric");
  await next(page);
  // graded work: on for a teacher, with the syllabus's assignments in it
  await expect(page.locator("#wz-graded")).toBeChecked();
  await expect(page.locator(".wz-qtitle")).toHaveCount(3);
  await next(page);
  // levels: in order for a course, with a target a class can reach (a class at 100% gives each of 4 galaxies 250 XP)
  await expect(page.locator('input[value="chain"]')).toBeChecked();
  await expect(page.locator("#wz-target")).toHaveValue("15");
  await expect(page.locator("#wz-math")).toContainText("250 XP");
  await next(page);
  await expect(page.locator(".sheet-body .sky svg")).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 10000 }), page.locator("#wz-dl").click({ timeout: 10000 })]);
  expect(dl.suggestedFilename()).toBe("raeomatic-film-101-intro-to-cinematography.json");
  const file = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  expect(file.goalGalaxy).toBe(1);
  expect(file.galaxies.map(g => g.name)).toEqual(["Camera Basics", "Lighting", "Set Life", "Composition"]);
  expect(file.galaxies[0]).toMatchObject({ start: "2027-01-12", end: "2027-01-30", after: null, target: 15 });
  expect(file.galaxies[1].after).toEqual({ id: file.galaxies[0].id, level: 5 });
  await page.locator("#wz-done").click();
  // it's the sky now, and Starla's plan is open
  const s = await sky(page);
  expect(s.example).toBe(false);
  expect(s.goal).toBe("FILM 101 Intro to Cinematography");
  expect(s.galaxies.map(g => [g.name, g.after, g.stars])).toEqual([
    ["Camera Basics", null, ["Operate a cinema camera safely"]],
    ["Lighting", "Camera Basics 5", ["Light a subject with three-point lighting"]],
    ["Set Life", "Lighting 5", ["Follow the call sheet", "Work safely around grip and electric"]],
    ["Composition", "Set Life 5", ["Frame shots with lines, thirds and depth"]]]);
  expect(s.classes[0]).toMatchObject({ name: "Intro to Cinematography", feeds: ["Camera Basics", "Lighting", "Set Life", "Composition"] });
  expect(s.classes[0].quests.map(q => q.due)).toEqual(["2027-01-23", "2027-02-13", "2027-03-13"]);
  await expect(page.locator('.views [aria-current="page"]')).toHaveAttribute("data-view", "orbit");
  expect(await page.evaluate(() => localStorage.getItem("goal-galaxy-wizard"))).toBeNull();
  // a student opens the teacher's file and gets the same sky, dates and all
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await tab(page, "guide");
  await page.locator("#gd-text").fill(JSON.stringify(file));
  await page.locator("#gd-go").click();
  const t = await sky(page);
  expect(t.galaxies.length).toBe(4);
  expect(await page.evaluate(() => S.galaxies[0].start + " " + S.galaxies[0].end)).toBe("2027-01-12 2027-01-30");
  await page.evaluate(() => { closeSheet(); view = "home"; render(); });     // the galaxy list is on Home
  await expect(page.locator(".gal").first()).toContainText("📅");
  expect(errs).toEqual([]);
});

test("a learner's set-up is kept if they leave, and adds to the sky they have", async ({ page }) => {
  await plant(page, MINE);
  await tab(page, "guide");
  await page.locator("#gd-wiz").click();
  await page.locator('[data-role="learn"]').click();
  await next(page);                                                      // no syllabus: skip
  await next(page);
  await expect(page.locator(".sheet-bar")).toContainText("Name your goal");
  await page.locator("#wz-goal").fill("Colorist");
  await next(page);
  await page.locator('[data-k="g.0.name"]').fill("Color grading");
  await page.locator('[data-k="g.0.start"]').fill("2027-03-01");
  await page.locator('[data-k="g.0.end"]').fill("2027-02-01");
  await next(page);
  await expect(page.locator(".sheet-bar")).toContainText("ends before it starts");
  await page.locator('[data-k="g.0.end"]').fill("2027-04-01");
  // leave halfway, come back later: the answers are still there
  await page.locator(".sheet-bar .back").click();
  await page.reload();
  await tab(page, "guide");
  await page.locator("#gd-wiz").click();
  await expect(page.locator(".wiz-resume")).toContainText("Colorist");
  await page.locator("#wz-resume").click();
  await expect(page.locator('[data-k="g.0.name"]')).toHaveValue("Color grading");
  await expect(page.locator('[data-k="g.0.end"]')).toHaveValue("2027-04-01");
  await next(page);
  await page.locator('[data-k="g.0.stars"]').fill("- Read a waveform\n- Build a look with a LUT");
  await next(page);
  await expect(page.locator("#wz-graded")).not.toBeChecked();           // a learner with no syllabus has no class to add
  await next(page);
  await expect(page.locator('input[value="open"]')).toBeChecked();
  await expect(page.locator("#wz-unlock")).toBeDisabled();
  await expect(page.locator("#wz-math")).toContainText("hours");
  // done steps can be tapped to go back
  await page.locator('.wiz-steps [data-wz-go="2"]').click();
  await expect(page.locator("#wz-goal")).toHaveValue("Colorist");
  for (let i = 0; i < 5; i++) await next(page);
  await expect(page.locator("#wz-dl")).toHaveCount(0);                   // the student download is for teachers
  await expect(page.locator(".sheet-bar #wz-done")).toHaveText("Add to my sky");
  await page.locator("#wz-done").click();
  const s = await sky(page);
  expect(s.goal).toBe("Gaffer");                                         // nothing of mine is changed
  expect(s.galaxies.map(g => g.name)).toEqual(["Lighting", "Grip", "Color grading"]);
  expect(s.galaxies[2]).toMatchObject({ target: 25, after: null, stars: ["Read a waveform", "Build a look with a LUT"] });
  expect(s.classes.length).toBe(1);
});

test("Starla offers the set-up when the sky is empty, and buttons are big enough for fingers", async ({ page }) => {
  await page.goto("./");
  await page.locator('[data-act="own"]').click();
  await page.locator(".sheet-bar .back").click();
  await expect(page.locator('.empty [data-act="wizard"]')).toBeVisible();
  await tab(page, "orbit");
  await page.locator('#plan-now + .tasks [data-go="wizard"]').click();
  await expect(page.locator("#sheet-h")).toHaveText("Let's build a sky");
  await page.locator('[data-role="teach"]').click();
  await next(page); await page.locator("#wz-goal").fill("Biology 101"); await next(page);
  for (const b of await page.locator(".sheet-card button:visible, .sheet-card input:not([type=checkbox]):not([type=radio]):not([type=file]):visible").all()){
    const box = await b.boundingBox(); expect(box.height).toBeGreaterThanOrEqual(44);
  }
});

// ---- Questions to think through, and constellations (groups of galaxies) ----
test("Starla: a question to think through gives room to think, shows a way to think about it, and keeps nothing you typed", async ({ page }) => {
  const errs = errorsOf(page);
  const THINK = { ...MINE, snacks: [{ id: "t-1", type: "think", galaxy: "g-light", title: "What makes a face feel trustworthy on camera?",
    body: "Soft light from the front, eyes that catch a light, and a camera at eye level.", note: "From a lighting class" }] };
  await plant(page, THINK);
  expect(await page.evaluate(() => S.snacks[0].note)).toBe("From a lighting class");
  await tab(page, "orbit");
  await page.locator("[data-orbtab=quiz]").click();
  await expect(page.locator("#orb-quiz .qq")).toHaveText("What makes a face feel trustworthy on camera?");
  await expect(page.locator("#orb-quiz .meta")).toContainText("Comet Cocoa");
  await page.locator("#orb-think").fill("my private idea 123");
  await page.locator("#orb-reveal").click();
  await expect(page.locator("#orb-quiz .orb-way")).toHaveText("Soft light from the front, eyes that catch a light, and a camera at eye level.");
  await expect(page.locator("#orb-quiz")).toContainText("From a lighting class");
  await page.locator("#orb-knew").click();
  await expect(page.locator("#orb-quiz .orb-fb")).toHaveClass(/good/);
  expect(await page.evaluate(() => S.snacks[0].box)).toBe(1);
  // "New to me" brings it back soon, kindly
  await page.locator("#orb-next").click();
  await page.locator("#orb-reveal").click();
  await page.locator("#orb-not").click();
  await expect(page.locator("#orb-quiz .orb-fb")).toContainText("A good one to sit with");
  expect(await page.evaluate(() => S.snacks[0].box)).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("goal-galaxy-v1"))).not.toContain("my private idea 123");
  // fed from the form like any snack
  await page.locator("[data-orbtab=feed]").click();
  await page.locator("[data-otype=think]").click();
  await page.locator("#o-title").fill("Why does a long lens feel lonely?");
  await page.locator("#o-body").fill("It squeezes the space and cuts the person off from what's around them.");
  await page.locator("#o-feed").click();
  await expect(page.locator("#o-err")).toContainText("Comet Cocoa filed under Lighting");
  await page.locator("[data-orbtab=pantry]").click();
  await expect(page.locator(".orb-snack")).toHaveCount(2);
  expect(errs).toEqual([]);
});

const GROUPED = { goalGalaxy: 1, v: 1, goal: { title: "Fashions, Flowers & Film", why: "" },
  galaxies: [
    { id: "f-cam", name: "Camera", emoji: "🎥", color: "Teal", target: 40, group: "Film", outcomes: [{ id: "s1", text: "Build a camera" }] },
    { id: "f-dit", name: "DIT", emoji: "💾", color: "Blue", target: 40, group: "Film", after: { id: "f-cam", level: 5 }, outcomes: [{ id: "s2", text: "Offload a card" }] },
    { id: "x-run", name: "Pre-order runs", emoji: "👗", color: "Pink", target: 30, group: "  Fashion  ", outcomes: [{ id: "s3", text: "Open a run" }] },
    { id: "x-look", name: "Lookbook", emoji: "📸", color: "Pink", target: 30, group: "Fashion", after: { id: "f-cam", level: 10 }, outcomes: [{ id: "s4", text: "Shoot a lookbook" }] },
    { id: "loose", name: "Money", emoji: "💵", color: "Green", target: 30, outcomes: [{ id: "s5", text: "Pay rent" }] }],
  courses: [], study: [] };

test("constellations: galaxies can be grouped, and the sky shows one group at a time", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, GROUPED);
  expect(await page.evaluate(() => S.galaxies.map(g => g.group || null))).toEqual(["Film", "Film", "Fashion", "Fashion", null]);
  expect(await page.evaluate(() => "group" in S.galaxies[4])).toBe(false);
  const chips = page.locator(".group-chips [data-vgroup]");
  await expect(chips).toHaveText(["All", "Film", "Fashion"]);                   // on Home, over the galaxy list
  await tab(page, "sky");                                                       // and on the Sky tab, over the sky
  await expect(chips).toHaveText(["All", "Film", "Fashion"]);
  await expect(page.locator(".sky svg g[data-g]")).toHaveCount(5);
  await chips.filter({ hasText: "Film" }).click();
  await expect(page.locator(".sky svg g[data-g]")).toHaveCount(2);
  await expect(chips.filter({ hasText: "Film" })).toHaveAttribute("aria-pressed", "true");
  await tab(page, "home");
  await expect(page.locator(".gal-list .gal")).toHaveCount(2);
  // a galaxy that opens after one in another group still shows, on its own row
  await tab(page, "sky");
  await page.locator(".group-chips [data-vgroup=Fashion]").click();
  await expect(page.locator(".sky svg g[data-g]")).toHaveCount(2);
  await tab(page, "home");
  await expect(page.locator(".gal-list")).toContainText("Lookbook");
  await page.reload();                                                          // the choice is remembered
  await expect(page.locator(".gal-list .gal")).toHaveCount(2);
  await page.locator(".group-chips [data-vgroup='']").click();
  await expect(page.locator(".gal-list .gal")).toHaveCount(5);
  // the galaxy form sets the group
  await page.evaluate(() => galaxyEdit(gById("loose")));
  await page.locator("#g-group").fill("Money & Home");
  await page.locator("#g-save").click();
  expect(await page.evaluate(() => gById("loose").group)).toBe("Money & Home");
  await expect(chips).toHaveText(["All", "Film", "Fashion", "Money & Home"]);
  await page.evaluate(() => galaxyEdit(gById("loose")));
  await page.locator("#g-group").fill("");
  await page.locator("#g-save").click();
  expect(await page.evaluate(() => "group" in gById("loose"))).toBe(false);
  expect(errs).toEqual([]);
});

test("constellations: Add to my sky fills in a missing group and never changes one I set; a wide row gets a wider sky", async ({ page }) => {
  await plant(page, { ...GROUPED, galaxies: GROUPED.galaxies.map(g => ({ ...g, group: g.id === "f-cam" ? "Camera work" : undefined })) });
  await expect(page.locator(".group-chips")).toHaveCount(0);                   // one group: nothing to choose between
  await page.evaluate(t => mergeSky(readIncoming(t).sky), JSON.stringify(GROUPED));
  expect(await page.evaluate(() => S.galaxies.map(g => g.group || null))).toEqual(["Camera work", "Film", "Fashion", "Fashion", null]);
  // six galaxies with nothing before them need more room than the usual 1000
  const six = { ...GROUPED, galaxies: Array.from({ length: 6 }, (_, i) => ({ id: "r" + i, name: "Root " + i, target: 20, outcomes: [{ id: "o" + i, text: "Star " + i }] })) };
  await plant(page, six);
  await tab(page, "sky");
  expect(await page.locator(".sky svg").getAttribute("viewBox")).toBe("0 0 1600 440");
});

test("a big sky can be moved around by dragging, swiping or the arrow keys, and zoomed in, out and to the whole sky; the zoom is kept", async ({ page }) => {
  const errs = errorsOf(page);
  await page.setViewportSize({ width: 800, height: 700 });
  const wide = { goalGalaxy: 1, v: 1, goal: { title: "DIT" }, courses: [], study: [],
    galaxies: Array.from({ length: 6 }, (_, i) => ({ id: "r" + i, name: "Root " + i, target: 20, outcomes: [{ id: "o" + i, text: "Star " + i }] })) };
  await plant(page, wide);
  await tab(page, "sky");
  const box = page.locator(".sky");
  await expect(box).toHaveAttribute("tabindex", "0");
  await expect(box).toHaveAttribute("aria-label", /arrow keys/);
  const size = () => box.evaluate(b => ({ sw: b.scrollWidth, cw: b.clientWidth, left: b.scrollLeft, svg: b.querySelector("svg").getBoundingClientRect().width, z: +b.dataset.zoom }));
  const first = await size();
  expect(first.sw).toBeGreaterThan(first.cw);                                  // wider than the box: there is somewhere to go
  // a mouse drag moves the sky and doesn't open the galaxy it started on
  await box.scrollIntoViewIfNeeded();
  const r = await box.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2 - 200, r.y + r.height / 2, { steps: 8 }); await page.mouse.up();
  expect((await size()).left).toBeGreaterThan(first.left);
  await expect(page.locator("#sheet")).toBeHidden();
  // the arrow keys move it too
  await box.focus(); const before = (await size()).left;
  await page.keyboard.press("ArrowLeft");
  await expect.poll(async () => (await size()).left).toBeLessThan(before);
  // zoom in, then the whole sky fits in the box
  await page.locator('[data-zoom="in"]').click();
  expect((await size()).z).toBeGreaterThan(first.z);
  expect((await size()).svg).toBeGreaterThan(first.svg);
  await expect(page.locator('[data-zoom="in"]')).toHaveCSS("min-height", "44px");
  await page.locator('[data-zoom="fit"]').click();
  const fit = await size();
  expect(fit.svg).toBeLessThanOrEqual(fit.cw + 1);
  await page.locator('[data-zoom="out"]').click();
  expect((await size()).z).toBeCloseTo(fit.z, 2);                            // no smaller than the whole sky
  // the zoom stays after a redraw and a reload, and a tap still opens a galaxy
  await page.reload();
  expect((await size()).z).toBeCloseTo(fit.z, 2);
  await page.locator(".sky [data-g]").first().click();
  await expect(page.locator(".sheet-card")).toBeVisible();
  expect(errs).toEqual([]);
});

test("an updated sky file swaps out what it gave before, but keeps anything worked on and a galaxy you renamed", async ({ page }) => {
  const errs = errorsOf(page);
  const OLD = { goalGalaxy: 1, v: 1, goal: { title: "DIT" }, study: [],
    galaxies: [{ id: "f-films", name: "Debut Film", target: 40, outcomes: [{ id: "s-old", text: "Shoot the big short" }, { id: "s-done", text: "Write the big short" }, { id: "s-keep", text: "Run a mini festival" }] },
               { id: "f-mine", name: "My Own Name", target: 40, outcomes: [] }],
    courses: [{ id: "c-q1", name: "Q1", galaxies: ["f-films"], categories: [], quests: [
      { id: "q-old", title: "Shoot the big short", category: "", points: 50, outcome: "s-old" },
      { id: "q-scored", title: "Write the big short", category: "", points: 50, outcome: "s-done" }] }],
    snacks: [{ id: "k-old", type: "think", galaxy: "f-films", title: "What is the big short about?", body: "One line." }] };
  await plant(page, OLD);
  await page.evaluate(() => { S.galaxies[0].outcomes[1].mastered = true; S.courses[0].quests[1].score = 50; persist(); });
  const NEW = { goalGalaxy: 1, goal: { title: "DIT" }, study: [],
    galaxies: [{ id: "f-films", name: "Small Films", target: 40, outcomes: [{ id: "s-new", text: "Shoot a small film a month" }, { id: "s-keep", text: "Run a mini festival" }] },
               { id: "f-mine", name: "Their Name", target: 40, outcomes: [] }],
    courses: [{ id: "c-q1", name: "Q1", galaxies: ["f-films"], quests: [{ id: "q-new", title: "Shoot your first small film", points: 50, star: "Shoot a small film a month" }] }],
    snacks: [{ id: "k-new", type: "think", galaxy: "f-films", title: "What will you try in your next short?", body: "Pick one thing." }],
    retire: ["s-old", "s-done", "q-old", "q-scored", "k-old"],
    renames: [{ id: "f-films", from: "Debut Film", to: "Small Films" }, { id: "f-mine", from: "Their Old Name", to: "Their Name" }] };
  const n = await page.evaluate(t => mergeSky(readIncoming(t).sky), JSON.stringify(NEW));
  expect(n.swapped).toBe(4);                                                   // a rename, an unworked star, an unscored quest, a snack
  const now = await sky(page);
  expect(now.galaxies.map(g => g.name)).toEqual(["Small Films", "My Own Name"]);
  expect(now.galaxies[0].stars).toEqual(["Write the big short ✓", "Run a mini festival", "Shoot a small film a month"]);
  expect(now.classes[0].quests.map(q => q.title)).toEqual(["Write the big short", "Shoot your first small film"]);
  expect(now.classes[0].quests[1].star).toBe("Shoot a small film a month");
  expect(await page.evaluate(() => S.snacks.map(x => x.id))).toEqual(["k-new"]);
  // the same file again changes nothing more, and a file without swaps still says nothing is removed
  expect((await page.evaluate(t => mergeSky(readIncoming(t).sky), JSON.stringify(NEW))).swapped).toBe(0);
  expect(errs).toEqual([]);
});

test("Home holds the header and the info; the Sky tab is just the sky, and fills the screen", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, MINE);
  await expect(page.locator('.views [aria-current="page"]')).toHaveAttribute("data-view", "home");
  await expect(page.locator(".hero h1")).toBeVisible();
  for (const w of ["How it plays", "Galaxies"]) await expect(page.locator("#game")).toContainText(w);
  await tab(page, "sky");
  await expect(page.locator(".hero")).toBeHidden();
  await expect(page.locator("#game .goalcard, #game .gal-list, #game .orb-stage")).toHaveCount(0);
  await expect(page.locator(".sky svg")).toBeVisible();
  // full screen: the sky box fills the window, the page doesn't scroll, and Esc or the button goes back
  const fs = page.locator('[data-act="skyfull"]');
  await fs.click();
  await expect(fs).toHaveAttribute("aria-pressed", "true");
  const win = await page.evaluate(() => [innerWidth, innerHeight]), box = await page.locator(".sky-box").boundingBox();
  expect(Math.round(box.width) >= win[0] - 1 && Math.round(box.height) >= win[1] - 1, JSON.stringify([win, box])).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator(".sky-box")).not.toHaveClass(/sky-full/);
  await fs.click(); await fs.click();
  await expect(fs).toHaveAttribute("aria-pressed", "false");
  // the tab is remembered on this device
  await page.reload();
  await expect(page.locator('.views [aria-current="page"]')).toHaveAttribute("data-view", "sky");
  expect(errs).toEqual([]);
});
