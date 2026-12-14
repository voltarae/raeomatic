// Pocket Starla: the keychain pet that opens from the corner of every page.
const { test, expect } = require("@playwright/test");

const errorsOf = page => { const errs = []; page.on("pageerror", e => errs.push(String(e))); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); }); return errs; };
const plant = async (page, data) => { await page.goto("./"); await page.evaluate(d => localStorage.setItem("goal-galaxy-v1", JSON.stringify(d)), data); await page.reload(); };
const SKY = { v: 1, goal: { title: "Gaffer", why: "" },
  galaxies: [{ id: "g-light", name: "Lighting", emoji: "💡", color: "Orange", target: 45, after: null,
    outcomes: [{ id: "o-1", text: "Light a face", mastered: false }, { id: "o-2", text: "Do power math", mastered: false }] }],
  courses: [], study: [], snacks: [], orbit: { xp: 30, fuel: 50, wear: [], streak: 0, best: 0, daily: { last: null, days: 0 } } };
const xp = page => page.evaluate(() => S.orbit.xp);

test("Pocket Starla opens from the corner, and her missions come from real learning", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, SKY);
  const fab = page.locator("#pocket-fab");
  await expect(fab).toHaveAttribute("aria-label", "Pocket Starla");
  await fab.click();
  await expect(page.locator("#sheet h3")).toHaveText("Pocket Starla");
  await expect(page.locator(".pk-mi")).toHaveCount(4);
  await expect(page.locator(".pk-key")).toHaveCount(3);
  await expect(page.locator('.pk-scr [role="meter"]')).toHaveCount(2);
  await expect(page.locator(".pk-brand")).toContainText("LV 1");

  // the menu is a toolbar: arrow keys move through it
  await page.locator(".pk-mi.sel").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "now");
  await expect(page.locator(".pk-mi.sel")).toBeFocused();
  await expect(page.locator(".pk-scr .pk-card").first()).toContainText("Light a face");

  // Select goes to Missions; nothing is ready before any work
  await page.locator('[data-pk="sel"]').click();
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "mis");
  await expect(page.locator('.pk-scr [data-pk="claim"]')).toHaveCount(0);

  // learning today: a snack and some study
  await page.evaluate(() => { S.snacks.push({ id: "s1", type: "fact", galaxy: "g-light", title: "Q", body: "A", box: 0, made: todayISO() });
    S.study.push({ id: "e1", title: "Read", date: todayISO(), kind: "study", hours: 1, galaxy: "g-light", outcome: null, note: "" }); persist(); render(); });
  await expect(fab).toHaveAttribute("aria-label", "Pocket Starla, 2 missions ready");
  await page.locator('.pk-mi[data-t="mis"]').click();
  await expect(page.locator('.pk-mi[data-t="mis"]')).toHaveAttribute("aria-label", "Missions, 2 ready");
  await expect(page.locator('.pk-scr [data-pk="claim"]')).toHaveCount(2);

  // OK claims the first one that's ready
  const before = await xp(page);
  await page.locator('[data-pk="ok"]').click();
  expect(await xp(page)).toBe(before + 15);
  await expect(page.locator(".pk-msg")).toContainText("Mission claimed!");

  // a star lit and the daily quiz done finish the day
  await page.evaluate(() => { S.galaxies[0].outcomes[0].mastered = true; S.orbit.daily.last = todayISO(); persist(); render(); });
  for (let i = 0; i < 3; i++) await page.locator('.pk-scr [data-pk="claim"]').first().click();
  await expect(page.locator(".pk-msg")).toContainText("Supernova day!");
  expect(await page.evaluate(() => [S.orbit.pocket.cl.length, S.orbit.pocket.days, orbFuel()])).toEqual([4, 1, 100]);
  await expect(fab).toHaveAttribute("aria-label", "Pocket Starla");

  // gear she has earned can be worn, and the shell changes and is kept with the sky
  await page.locator('.pk-mi[data-t="gear"]').click();
  await expect(page.locator('[data-pk="wear"]').first()).toBeVisible();
  await page.locator('[data-pk="shell"][data-s="night"]').click();
  await expect(page.locator(".pk-device")).toHaveClass(/s-night/);
  await expect(page.locator('[data-pk="shell"][data-s="night"]')).toHaveAttribute("aria-pressed", "true");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("goal-galaxy-v1")).orbit.pocket);
  expect([saved.shell, saved.cl.length]).toEqual(["night", 4]);

  // Back goes home, then closes; it all comes back after a reload
  await page.locator('[data-pk="back"]').click();
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "home");
  await page.locator('[data-pk="back"]').click();
  await expect(page.locator("#sheet")).toBeHidden();
  await page.reload();
  expect(await page.evaluate(() => [S.orbit.pocket.shell, S.orbit.pocket.cl.length])).toEqual(["night", 4]);
  expect(errs).toEqual([]);
});

test("A step in the pocket takes you there, and the Starla tab opens the pocket too", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, SKY);
  await page.locator('.views [data-view="orbit"]').click();
  await page.locator('[data-orb="pocket"]').click();
  await expect(page.locator("#sheet h3")).toHaveText("Pocket Starla");
  await page.locator('.pk-mi[data-t="mis"]').click();
  await page.locator('.pk-scr [data-pk="go"][data-to="feed"]').click();
  await expect(page.locator("#sheet")).toBeHidden();
  await expect(page.locator('[data-orbtab="feed"]')).toHaveAttribute("aria-selected", "true");
  expect(errs).toEqual([]);
});
