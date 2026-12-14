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
  await expect(page.locator(".pk-key")).toHaveCount(4);
  expect(await page.locator(".pk-key").evaluateAll(a => a.map(k => k.getAttribute("aria-label").split(":")[0]))).toEqual(["Left", "Right", "Enter", "Escape"]);
  await expect(page.locator('.pk-scr [role="meter"]')).toHaveCount(2);
  await expect(page.locator(".pk-brand")).toContainText("LV 1");

  // one screen size on every screen, and the keychain fits inside the window with its keys side by side
  const sizes = [];
  for (const t of ["home", "now", "mis", "gear"]){
    await page.locator(`.pk-mi[data-t="${t}"]`).click();
    sizes.push(await page.evaluate(() => {
      const r = e => e.getBoundingClientRect(), d = r(document.querySelector(".pk-device")), sc = document.querySelector(".pk-scr");
      const inside = [...document.querySelectorAll(".pk-key, .pk-keys small, .pk-menu, .pk-line, .pk-brand")].every(e => { const b = r(e); return b.left >= d.left - 1 && b.right <= d.right + 1 && b.top >= d.top - 1 && b.bottom <= d.bottom + 1; });
      const keys = [...document.querySelectorAll(".pk-key")].map(r), apart = keys.every((a, i) => keys.every((b, j) => i === j || a.right <= b.left + 1 || b.right <= a.left + 1));
      // each key's name sits above it; the screen, its line, the keys and the links under the keychain never overlap
      const above = [...document.querySelectorAll(".pk-kc")].every(c => r(c.querySelector("small")).bottom <= r(c.querySelector(".pk-key")).top + 1);
      const parts = [".pk-scr", ".pk-line", ".pk-keys", ".pk-dock"].map(q => r(document.querySelector(q)));
      const stacked = parts.every((a, i) => i === 0 || parts[i - 1].bottom <= a.top + 1);
      const dock = r(document.querySelector(".pk-dock"));
      return { scr: Math.round(r(sc).height), dev: Math.round(d.height), inside, apart, above, stacked, wide: sc.scrollWidth <= sc.clientWidth + 1,
        fits: dock.bottom + scrollY <= innerHeight, page: document.documentElement.scrollWidth <= innerWidth };
    }));
  }
  expect(new Set(sizes.map(x => x.scr + "/" + x.dev)).size, JSON.stringify(sizes)).toBe(1);
  expect(sizes.every(x => x.inside && x.apart && x.above && x.stacked && x.wide && x.fits && x.page), JSON.stringify(sizes)).toBe(true);
  expect(await page.locator(".pk-dock .pk-dk").evaluateAll(a => a.map(x => x.textContent.trim()))).toEqual(["Bookmark", "Starmatic home", "About Starla"]);
  // a short window (an iPad on its side, a phone with its bars): it still fits, one screen size, and Up and Down scroll the screen
  for (const vp of [{ width: 1024, height: 640 }, { width: 390, height: 667 }]){
    await page.setViewportSize(vp);
    const fit = [];
    for (const t of ["home", "gear"]){
      await page.locator(`.pk-mi[data-t="${t}"]`).click();
      fit.push(await page.evaluate(() => ({ scr: Math.round(document.querySelector(".pk-scr").getBoundingClientRect().height),
        fits: document.querySelector(".pk-dock").getBoundingClientRect().bottom + scrollY <= innerHeight, page: document.documentElement.scrollWidth <= innerWidth })));
    }
    expect(fit.every(x => x.fits && x.page && x.scr === fit[0].scr), JSON.stringify(vp) + " " + JSON.stringify(fit)).toBe(true);
  }
  await page.locator(".pk-scr").focus();
  const tall = await page.evaluate(() => { const sc = document.querySelector(".pk-scr"); return sc.scrollHeight > sc.clientHeight + 10; });
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown");
  const down = await page.evaluate(() => document.querySelector(".pk-scr").scrollTop);
  await page.keyboard.press("ArrowUp");
  const up = await page.evaluate(() => document.querySelector(".pk-scr").scrollTop);
  expect(tall && down > 0 && up < down, JSON.stringify({ tall, down, up })).toBe(true);
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "gear");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.pk-mi[data-t="home"]').click();

  // the menu is a toolbar: arrow keys move through it
  await page.locator(".pk-mi.sel").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "now");
  await expect(page.locator(".pk-mi.sel")).toBeFocused();
  await expect(page.locator(".pk-scr .pk-card").first()).toContainText("Light a face");

  // Right goes on to Missions, and the address follows so the screen can be bookmarked; nothing is ready before any work
  await page.locator('[data-k="nxt"]').click();
  await expect(page).toHaveURL(/#pocket-mis$/);
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "mis");
  await expect(page.locator('.pk-scr [data-pk="claim"]')).toHaveCount(0);

  // learning today: a snack and some study
  await page.evaluate(() => { S.snacks.push({ id: "s1", type: "fact", galaxy: "g-light", title: "Q", body: "A", box: 0, made: todayISO() });
    S.study.push({ id: "e1", title: "Read", date: todayISO(), kind: "study", hours: 1, galaxy: "g-light", outcome: null, note: "" }); persist(); render(); });
  await expect(fab).toHaveAttribute("aria-label", "Pocket Starla, 2 missions ready");
  await page.locator('.pk-mi[data-t="mis"]').click();
  await expect(page.locator('.pk-mi[data-t="mis"]')).toHaveAttribute("aria-label", "Missions, 2 ready");
  await expect(page.locator('.pk-scr [data-pk="claim"]')).toHaveCount(2);

  // Enter claims the first one that's ready
  await expect(page.locator('[data-k="ent"]')).toHaveAttribute("aria-label", "Enter: Claim this mission");
  await expect(page.locator(".pk-hint")).toHaveText("Enter: Claim this mission");
  const before = await xp(page);
  await page.locator('[data-k="ent"]').click();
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

  // Escape goes back to the menu on home, then closes and leaves the address as it was; it all comes back after a reload
  await page.locator('[data-k="esc"]').click();
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "home");
  await expect(page.locator(".pk-mi.sel")).toBeFocused();
  await page.locator('[data-k="esc"]').click();
  await expect(page.locator("#sheet")).toBeHidden();
  expect(new URL(page.url()).hash).toBe("");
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

test("A bookmark opens Pocket Starla on its screen, and the keyboard keys work like the keychain's", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, SKY);
  // the corner button shows her on a little screen
  await expect(page.locator("#pocket-fab .pk-fab-lcd svg")).toHaveCount(1);
  await page.goto("./#pocket-gear");
  await expect(page.locator("#sheet h3")).toHaveText("Pocket Starla");
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "gear");
  await expect(page.locator('.pk-dock [data-pk="book"]')).toHaveAttribute("href", /#pocket-gear$/);
  // Enter on Gear tries the next shell; Right wraps round to Home
  await page.locator('[data-k="ent"]').click();
  await expect(page.locator(".pk-msg")).toContainText("shell!");
  await page.locator(".pk-scr").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "home");
  await expect(page).toHaveURL(/#pocket$/);
  // Enter on Home gives a tip, Left goes back to Gear, Escape comes home and then closes
  await page.locator('[data-k="ent"]').click();
  await expect(page.locator(".pk-msg")).not.toBeEmpty();
  await page.locator(".pk-scr").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "gear");
  await page.keyboard.press("Escape");
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "home");
  await expect(page.locator(".pk-mi.sel")).toBeFocused();
  await expect(page.locator("#sheet")).toBeVisible();
  // About Starla opens her page; the pocket comes back from the corner
  await page.locator('.pk-dock [data-pk="about"]').click();
  await expect(page.locator("#sheet")).toBeHidden();
  await expect(page.locator('.views [data-view="orbit"]')).toHaveAttribute("aria-current", /page|true/);
  await page.locator("#pocket-fab").click();
  await page.locator(".pk-mi.sel").focus();
  await page.keyboard.press("Escape");
  await expect(page.locator("#sheet")).toBeHidden();
  expect(new URL(page.url()).hash).toBe("");
  expect(errs).toEqual([]);
});
