// Pocket Starla: the keychain pet that opens from the corner of every page.
const { test, expect } = require("@playwright/test");

const errorsOf = page => { const errs = []; page.on("pageerror", e => errs.push(String(e))); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); }); return errs; };
const plant = async (page, data) => { await page.goto("./"); await page.evaluate(d => localStorage.setItem("goal-galaxy-v1", JSON.stringify(d)), data); await page.reload(); };
const SKY = { v: 1, goal: { title: "Gaffer", why: "" },
  galaxies: [{ id: "g-light", name: "Lighting", emoji: "💡", color: "Orange", target: 45, after: null,
    outcomes: [{ id: "o-1", text: "Light a face", mastered: false }, { id: "o-2", text: "Do power math", mastered: false }] }],
  courses: [], study: [], snacks: [], orbit: { xp: 30, fuel: 50, wear: [], streak: 0, best: 0, daily: { last: null, days: 0 } } };
const xp = page => page.evaluate(() => S.orbit.xp);
// a careful look at the keychain, for one screen: the pad is a real cross round its middle dimple, every button is big enough to
// tap, no words spill out of the screen or the shell, and a map of where everything sits (printed when a check fails)
const keyAudit = ([p, root, attr]) => {
  const R = (e) => e.getBoundingClientRect(), q = (s) => document.querySelector(root + ' .' + p + '-' + s);
  const key = (v) => R(document.querySelector(root + ' .' + p + '-key[data-' + attr + '="' + v + '"]'));
  const U = key('up'), D = key('dn'), L = key('prev'), Rt = key('nxt'), E = R(q('hub')), pad = R(q('pad'));
  const cx = (r) => (r.left + r.right) / 2, cy = (r) => (r.top + r.bottom) / 2;
  const cross = Math.abs(cx(U) - cx(E)) < 2 && Math.abs(cx(D) - cx(E)) < 2 && Math.abs(cy(L) - cy(E)) < 2 && Math.abs(cy(Rt) - cy(E)) < 2 &&
    U.bottom <= E.top + 1 && D.top >= E.bottom - 1 && L.right <= E.left + 1 && Rt.left >= E.right - 1 &&
    [U, D, L, Rt, E].every((r) => r.left >= pad.left - 1 && r.right <= pad.right + 1 && r.top >= pad.top - 1 && r.bottom <= pad.bottom + 1);
  const dev = q('device'), scr = q('scr'), sr = R(scr), dr = R(dev);
  const shown = (e) => { const r = R(e); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.className || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 30);
  // anything to press, on the keychain or the links under it, is at least 24 by 24 (WCAG 2.5.8); the keys are 30 or more
  const hits = [...dev.querySelectorAll('button, select, input, a'), ...document.querySelectorAll(root + ' .' + p + '-dock a, ' + root + ' .' + p + '-dock button')].filter(shown);
  const small = hits.filter((e) => { const r = R(e), min = e.classList.contains(p + '-key') ? 30 : 24; return r.width < min - .5 || r.height < min - .5; }).map((e) => name(e) + ' ' + Math.round(R(e).width) + 'x' + Math.round(R(e).height));
  // words: every bit of text on the screen stays inside it from side to side, and the shell's own words stay on the shell
  const spill = [];
  for (const e of dev.querySelectorAll('*')) {
    // text kept for screen readers only (.sr-only) is clipped to 1px on purpose, so it is not words on the screen
    if (!shown(e) || e.closest('.sr-only') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = R(e), box = scr.contains(e) ? sr : dr;
    if (r.left < box.left - 1 || r.right > box.right + 1) spill.push(name(e) + ' ' + Math.round(r.left - box.left) + '/' + Math.round(box.right - r.right));
    const cs = getComputedStyle(e);
    if (e.scrollWidth > e.clientWidth + 1 && cs.overflowX !== 'visible' && e !== scr && !e.classList.contains(p + '-line')) spill.push(name(e) + ' cut ' + e.scrollWidth + '>' + e.clientWidth);
  }
  const box = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(',');
  const map = { win: innerWidth + 'x' + innerHeight, device: box(dr), screen: box(sr), line: box(R(q('line'))), pad: box(pad), enter: box(E),
    esc: box(key('esc')), dock: box(R(q('dock'))), tight: dev.closest('.' + p + '-tight') ? 1 : 0 };
  return { cross, small, spill: spill.slice(0, 12), map };
};
const audit = async (page, at) => Object.assign({ at }, await page.evaluate(keyAudit, ["pk", "#sheet", "k"]));
const lookOk = (ls, where) => {
  expect(ls.every(x => x.cross), where + " cross " + JSON.stringify(ls.map(x => x.map))).toBe(true);
  expect(ls.flatMap(x => x.small.map(s => x.at + ": " + s)), where + " big enough to tap").toEqual([]);
  expect(ls.flatMap(x => x.spill.map(s => x.at + ": " + s)), where + " no words spill out").toEqual([]);
};

test("Pocket Starla opens from the corner, and her missions come from real learning", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, SKY);
  const fab = page.locator("#pocket-fab");
  await expect(fab).toHaveAttribute("aria-label", "Pocket Starla");
  await fab.click();
  await expect(page.locator("#sheet h3")).toHaveText("Pocket Starla");
  await expect(page.locator(".pk-mi")).toHaveCount(4);
  await expect(page.locator(".pk-key")).toHaveCount(6);
  expect(await page.locator(".pk-key").evaluateAll(a => a.map(k => k.getAttribute("aria-label").split(":")[0]))).toEqual(["Up", "Left", "Right", "Down", "Enter", "Escape"]);
  await expect(page.locator(".pk-pad .pk-dp")).toHaveCount(4);
  await expect(page.locator('.pk-scr [role="meter"]')).toHaveCount(2);
  // the name plate (name and level) sits on her home screen, beside her meters
  await expect(page.locator(".pk-scr .pk-plate")).toContainText("LV 1");

  // one screen size on every screen, and the keychain fits inside the window with its keys side by side
  const sizes = [], looks = [];
  for (const t of ["home", "now", "mis", "gear"]){
    await page.locator(`.pk-mi[data-t="${t}"]`).click();
    sizes.push(await page.evaluate(() => {
      const r = e => e.getBoundingClientRect(), d = r(document.querySelector(".pk-device")), sc = document.querySelector(".pk-scr");
      const inside = [...document.querySelectorAll(".pk-key, .pk-keys small, .pk-mark, .pk-menu, .pk-line")].every(e => { const b = r(e); return b.left >= d.left - 1 && b.right <= d.right + 1 && b.top >= d.top - 1 && b.bottom <= d.bottom + 1; });
      const keys = [...document.querySelectorAll(".pk-key")].map(r), apart = keys.every((a, i) => keys.every((b, j) => i === j || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1));
      // Move sits top left beside the cross pad, Enter and Esc sit over their own round keys with Enter to the left,
      // and the pet's name sits under those two; no name touches a key. The screen, its line, the keys and the footer never overlap
      const allKeys = [...document.querySelectorAll(".pk-key")].map(r), tags = [...document.querySelectorAll(".pk-keys small, .pk-mark")].map(r);
      const clear = tags.every(n => allKeys.every(k => n.right <= k.left + 1 || k.right <= n.left + 1 || n.bottom <= k.top + 1 || k.bottom <= n.top + 1));
      const mv = r(document.querySelector(".pk-kl small")), pad = r(document.querySelector(".pk-pad")), mk = r(document.querySelector(".pk-mark"));
      const [en, es] = [...document.querySelectorAll(".pk-kb small")].map(r), ek = r(document.querySelector('[data-k="ent"]')), xk = r(document.querySelector('[data-k="esc"]'));
      const above = clear && mv.right <= pad.left + 1 && mv.top <= pad.top + pad.height / 3 && Math.abs(en.top - mv.top) <= 6 && en.right <= es.left + 1
        && en.bottom <= ek.top + 1 && es.bottom <= xk.top + 1 && ek.right <= xk.left + 1 && xk.width < ek.width && mk.top >= Math.max(ek.bottom, xk.bottom) - 1;
      const parts = [".pk-scr", ".pk-line", ".pk-keys", ".pk-dock"].map(q => r(document.querySelector(q)));
      const stacked = parts.every((a, i) => i === 0 || parts[i - 1].bottom <= a.top + 1);
      const dock = r(document.querySelector(".pk-dock"));
      // the screen sits inside the purple shell: each of its rounded top corners is inside the shell's rounded corner
      const dev = document.querySelector(".pk-device"), cs = getComputedStyle(dev), bz = r(document.querySelector(".pk-bezel"));
      const rad = v => { const [x, y] = v.split(" ").map(parseFloat); return [x, y === undefined || isNaN(y) ? x : y]; };
      const inCorner = ([rx, ry], px, py) => px >= rx || py >= ry || ((rx - px) / rx) ** 2 + ((ry - py) / ry) ** 2 <= 1;
      const k = 30 * (1 - Math.SQRT1_2), inShell = [[rad(cs.borderTopLeftRadius), bz.left + k - d.left], [rad(cs.borderTopRightRadius), d.right - bz.right + k]]
        .every(([rr, px]) => inCorner(rr, px - 4, bz.top + k - d.top - 4) && inCorner(rr, px - 4, bz.top - d.top + 30) && inCorner(rr, bz.left - d.left + 30 - 4, bz.top - d.top - 4 + 0) );
      return { inShell, scr: Math.round(r(sc).height), dev: Math.round(d.height), inside, apart, above, stacked, wide: sc.scrollWidth <= sc.clientWidth + 1,
        whole: sc.scrollHeight <= sc.clientHeight + 1, below: dock.top >= d.bottom,
        fits: dock.bottom + scrollY <= innerHeight, page: document.documentElement.scrollWidth <= innerWidth };
    }));
    looks.push(await audit(page, t));
  }
  lookOk(looks, "390x844");
  expect(new Set(sizes.map(x => x.scr + "/" + x.dev)).size, JSON.stringify(sizes)).toBe(1);
  expect(sizes.every(x => x.inside && x.inShell && x.apart && x.above && x.stacked && x.wide && x.fits && x.page && x.below), JSON.stringify(sizes)).toBe(true);
  // on a phone, her whole home screen shows with nothing to scroll: Starla, her meters, her tip and the streak
  expect(sizes[0].whole, "home fits " + JSON.stringify(sizes[0])).toBe(true);
  // and inside the Claude app's viewer on a big iPhone, which takes some of the height for its own bar
  await page.setViewportSize({ width: 430, height: 780 });
  await page.locator('.pk-mi[data-t="home"]').click();
  const inApp = await page.evaluate(() => { const sc = document.querySelector(".pk-scr"); return { h: sc.clientHeight, need: sc.scrollHeight }; });
  expect(inApp.need <= inApp.h + 1, "home fits at 430x780 " + JSON.stringify(inApp)).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.locator(".pk-dock .pk-dk").evaluateAll(a => a.map(x => x.getAttribute("aria-label") || x.textContent.trim()))).toEqual(["Bookmark", "Starmatic home", "About Starla"]);
  // a short window (an iPad on its side, a phone with its bars): it still fits, one screen size, and Up and Down scroll the screen
  for (const vp of [{ width: 1024, height: 640 }, { width: 390, height: 667 }]){
    await page.setViewportSize(vp);
    const fit = [];
    for (const t of ["home", "gear"]){
      await page.locator(`.pk-mi[data-t="${t}"]`).click();
      fit.push(await page.evaluate(() => ({ scr: Math.round(document.querySelector(".pk-scr").getBoundingClientRect().height),
        fits: document.querySelector(".pk-dock").getBoundingClientRect().bottom + scrollY <= innerHeight, page: document.documentElement.scrollWidth <= innerWidth })));
      lookOk([await audit(page, t)], JSON.stringify(vp));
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
  // the pad's Down button scrolls the screen too, and stays on it
  await page.locator('[data-k="dn"]').click(); await page.waitForTimeout(700);
  const padDown = await page.evaluate(() => document.querySelector(".pk-scr").scrollTop);
  expect(padDown, JSON.stringify({ up, padDown })).toBeGreaterThan(up);
  await expect(page.locator(".pk-mi.sel")).toHaveAttribute("data-t", "gear");
  // "More" shows while there's more below, and goes at the bottom of the screen
  await page.evaluate(() => { const sc = document.querySelector(".pk-scr"); sc.scrollTop = 0; sc.dispatchEvent(new Event("scroll")); });
  await expect(page.locator(".pk-sw")).toHaveClass(/\bmore\b/);
  await page.evaluate(() => { const sc = document.querySelector(".pk-scr"); sc.scrollTop = sc.scrollHeight; sc.dispatchEvent(new Event("scroll")); });
  await expect(page.locator(".pk-sw")).not.toHaveClass(/\bmore\b/);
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
