// Reports: a record of what got done. Raeomatic fills a draft from the sky; the player adds the rest.
const { test, expect } = require("@playwright/test");
const errorsOf = page => { const errs = []; page.on("pageerror", e => errs.push(String(e))); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); }); return errs; };
const plant = async (page, data) => { await page.goto("./"); await page.evaluate(d => localStorage.setItem("goal-galaxy-v1", JSON.stringify(d)), data); await page.reload(); };
const tab = async (page, name) => { await page.locator("#banner").waitFor({ state: "hidden", timeout: 10000 }); await page.locator(`.views [data-view="${name}"]`).click({ timeout: 10000 }); };
const today = () => { const d = new Date(), z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };

const skyWith = t => ({ goalGalaxy: 1, v: 1, goal: { title: "Get my first aid card", why: "" },
  galaxies: [{ id: "g-aid", name: "First aid", emoji: "🩹", color: "Teal", target: 40, after: null, group: "Safety",
    outcomes: [{ id: "o-1", text: "Do CPR on a practice dummy", mastered: true, on: t }, { id: "o-2", text: "Wrap a sprained ankle", mastered: true }, { id: "o-3", text: "Use an AED", mastered: false }] }],
  courses: [{ id: "c-1", name: "First Aid Basics", code: "FA1", galaxies: ["g-aid"], categories: [],
    quests: [{ id: "q-1", title: "Pass the CPR quiz", category: "", due: t, points: 10, score: 10, done: true, doneOn: t, outcome: "o-1" },
             { id: "q-2", title: "Read chapter 1", category: "", due: null, points: 10, score: null, done: true }] }],
  study: [{ id: "s-1", title: "Practice class", date: t, kind: "study", hours: 2, galaxy: "g-aid" }] });

test("make a report for this month, save it, and find it after a reload", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, skyWith(today()));
  await tab(page, "reports");
  await expect(page.getByText("No reports yet.")).toBeVisible();
  await page.locator('[data-rpquick="month"]').first().click();
  const sheet = page.locator(".sheet-card");
  await expect(sheet.getByText("Do CPR on a practice dummy")).toBeVisible();
  await expect(sheet.getByText("Pass the CPR quiz")).toBeVisible();
  await expect(sheet.locator("#rp-early")).toBeVisible();              // 2 wins finished before dates were kept
  await expect(sheet.locator("#rp-nums")).toHaveValue(/2 hours of study/);
  await sheet.locator("#rp-people").fill("Sam: practiced with me");
  await sheet.locator("#rp-hard").fill("Nervous about the quiz");
  await sheet.locator("#rp-more").fill("Signed up for the full course");
  await page.locator("#rp-save").click();
  await expect(sheet.locator("h3")).toContainText(new Date().toLocaleDateString(undefined, { month: "long" }));
  await expect(sheet.locator(".rp-say")).toContainText("hard thing");
  await expect(sheet.getByText("Signed up for the full course")).toBeVisible();
  await expect(sheet.locator(".rp-ul li.proud")).toHaveCount(1);       // a perfect score counts as proud
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("goal-galaxy-v1")).reports);
  expect(saved).toHaveLength(1);
  expect(saved[0].wins.map(w => w.source).sort()).toEqual(["manual", "quest", "star"]);
  expect(saved[0].people[0]).toEqual({ name: "Sam", role: "practiced with me" });
  await page.reload();
  await expect(page.locator(".rp-card")).toHaveCount(1);
  expect(errs).toEqual([]);
});

test("edit and delete a report", async ({ page }) => {
  await plant(page, { ...skyWith(today()), reports: [{ id: "r-1", title: "Spring term", kind: "term", from: "2027-02-08", to: "2027-06-07",
    wins: [{ id: "w1", text: "Finished my first class", proud: true }], skills: ["Splinting"], people: [], hardThings: [], proudMoments: [], next: [], numbers: [] }] });
  await tab(page, "reports");
  await page.locator('[data-report="r-1"]').click();
  await expect(page.locator(".sheet-card h3")).toHaveText("Spring term");
  await page.locator("#rp-edit").click();
  await page.locator("#rp-title").fill("Spring term 2027");
  await page.locator("#rp-save").click();
  await expect(page.locator(".sheet-card h3")).toHaveText("Spring term 2027");
  expect(await page.evaluate(() => S.reports.length)).toBe(1);
  await page.locator("#rp-del").click(); await page.locator("#rp-del").click();
  await expect(page.locator(".rp-card")).toHaveCount(0);
});

test("lighting a star or turning in a quest keeps the day, and old skies open with no reports", async ({ page }) => {
  const old = skyWith(today()); old.galaxies[0].outcomes.forEach(o => { delete o.on; o.mastered = false; });
  await plant(page, old);
  expect(await page.evaluate(() => S.reports)).toEqual([]);
  await page.evaluate(() => openGalaxy("g-aid"));
  await page.locator('[data-master="o-3"]').click();
  expect(await page.evaluate(() => S.galaxies[0].outcomes.find(o => o.id === "o-3").on)).toBe(today());
  await page.locator('[data-master="o-3"]').click();
  expect(await page.evaluate(() => "on" in S.galaxies[0].outcomes.find(o => o.id === "o-3"))).toBe(false);
});

test("log a day's work in a report: hours become XP, a new galaxy and a lit star", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, { goalGalaxy: 1, v: 1, goal: { title: "First aid", why: "" }, galaxies: [{ id: "g-aid", name: "First aid", emoji: "🩹", color: "Teal", target: 40, after: null, outcomes: [] }], courses: [], study: [] });
  await tab(page, "reports");
  await page.locator('[data-rpquick="day"]').first().click();
  await page.locator("#rp-l0-t").fill("Practiced splints on a friend");
  await page.locator("#rp-l0-g").selectOption("__new");
  await page.locator("#rp-l0-n").fill("Splinting");
  await page.locator("#rp-l0-h").fill("1.5");
  await page.locator("#rp-l0-s").check();
  await expect(page.locator("#rp-sum")).toContainText("Today you put in 1.5 hours across Splinting and earned 1 new star");
  await page.locator("#rp-save").click();
  await expect(page.locator(".sheet-card .rp-say")).toContainText("+80 XP");
  const s = await page.evaluate(() => ({ g: S.galaxies.map(g => [g.name, g.outcomes.map(o => o.text + (o.mastered ? " ✓" : ""))]), study: S.study.map(e => [e.title, e.hours]), logged: S.reports[0].logged.length }));
  expect(s.g).toEqual([["First aid", []], ["Splinting", ["Practiced splints on a friend ✓"]]]);
  expect(s.study).toEqual([["Practiced splints on a friend", 1.5]]);
  expect(s.logged).toBe(1);
  expect(errs).toEqual([]);
});

test("work logged in a year report keeps its own date inside the year", async ({ page }) => {
  await plant(page, { goalGalaxy: 1, v: 1, goal: { title: "First aid", why: "" }, galaxies: [{ id: "g-aid", name: "First aid", emoji: "🩹", color: "Teal", target: 40, after: null, outcomes: [] }], courses: [], study: [] });
  await tab(page, "reports");
  await page.locator('[data-rpquick="year"]').first().click();
  const y = new Date().getFullYear();
  await page.locator("#rp-l0-t").fill("CPR class");
  await page.locator("#rp-l0-h").fill("3");
  await page.locator("#rp-l0-d").fill(`${y - 1}-06-01`);
  await page.locator("#rp-save").click();
  await expect(page.locator("#rp-err")).toContainText("outside this report's dates");
  await page.locator("#rp-l0-d").fill(`${y}-03-14`);
  await page.locator("#rp-save").click();
  expect(await page.evaluate(() => S.study[0].date)).toBe(`${y}-03-14`);
});
