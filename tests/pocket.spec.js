// Pocket Starla: the keychain pet that opens from the corner of every page.
const { test, expect } = require("@playwright/test");

const errorsOf = page => { const errs = []; page.on("pageerror", e => errs.push(String(e))); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); }); return errs; };
const plant = async (page, data) => { await page.goto("./"); await page.evaluate(d => localStorage.setItem("goal-galaxy-v1", JSON.stringify(d)), data); await page.reload(); };
const SKY = { v: 1, goal: { title: "Gaffer", why: "" },
  galaxies: [{ id: "g-light", name: "Lighting", emoji: "💡", color: "Orange", target: 45, after: null,
    outcomes: [{ id: "o-1", text: "Light a face", mastered: false }, { id: "o-2", text: "Do power math", mastered: false }] }],
  courses: [{ id: "c-1", name: "Lighting 101", code: "", instructor: "", term: "", galaxies: ["g-light"], categories: [],
    quests: [{ id: "q-1", title: "Light a portrait", cat: "", due: "2020-01-10", max: 50, score: null, done: false, extra: false, outcome: null }] }],
  study: [], snacks: [], orbit: { xp: 30, fuel: 50, wear: [], streak: 0, best: 0, daily: { last: null, days: 0 } } };
const TABS = ["home", "snack", "quiz", "due", "mis", "prog"];
const tab = (page, t) => page.locator(`#pk .pk-mi[data-v="${t}"]`).click();
// a careful look at the keychain, for one screen: the pad is a real cross round its middle dimple, every button is big enough to
// tap, no words spill out of the screen or the shell, the keys sit apart inside the shell, and a map of where everything sits
const keyAudit = () => {
  const R = (e) => e.getBoundingClientRect(), q = (s) => document.querySelector("#pk .pk-" + s), key = (v) => R(document.querySelector(`#pk .pk-key[data-k="${v}"]`));
  const U = key("up"), D = key("dn"), L = key("prev"), Rt = key("nxt"), E = R(q("hub")), pad = R(q("pad"));
  const cx = (r) => (r.left + r.right) / 2, cy = (r) => (r.top + r.bottom) / 2;
  const cross = Math.abs(cx(U) - cx(E)) < 2 && Math.abs(cx(D) - cx(E)) < 2 && Math.abs(cy(L) - cy(E)) < 2 && Math.abs(cy(Rt) - cy(E)) < 2 &&
    U.bottom <= E.top + 1 && D.top >= E.bottom - 1 && L.right <= E.left + 1 && Rt.left >= E.right - 1 &&
    [U, D, L, Rt, E].every((r) => r.left >= pad.left - 1 && r.right <= pad.right + 1 && r.top >= pad.top - 1 && r.bottom <= pad.bottom + 1);
  const dev = q("device"), scr = q("scr"), sr = R(scr), dr = R(dev);
  const shown = (e) => { const r = R(e); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
  const name = (e) => (e.getAttribute("aria-label") || e.textContent || e.className || e.tagName).trim().replace(/\s+/g, " ").slice(0, 30);
  // anything to press on the keychain or in the menu under it is at least 24 by 24 (WCAG 2.5.8); the keys are 30 or more
  const hits = [...document.querySelectorAll("#pk button, #pk select, #pk input, #pk a")].filter(shown);
  const small = hits.filter((e) => { const r = R(e), min = e.classList.contains("pk-key") ? 30 : 24; return r.width < min - .5 || r.height < min - .5; }).map((e) => name(e) + " " + Math.round(R(e).width) + "x" + Math.round(R(e).height));
  // words: every bit of text on the screen stays inside it from side to side, and the shell's own words stay on the shell
  const spill = [];
  for (const e of dev.querySelectorAll("*")) {
    if (!shown(e) || e.closest(".sr-only") || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = R(e), box = scr.contains(e) ? sr : dr;
    if (r.left < box.left - 1 || r.right > box.right + 1) spill.push(name(e) + " " + Math.round(r.left - box.left) + "/" + Math.round(box.right - r.right));
  }
  const keys = [...document.querySelectorAll("#pk .pk-key")].map(R);
  const apart = keys.every((a, i) => keys.every((b, j) => i === j || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1));
  const inside = keys.every((b) => b.left >= dr.left - 1 && b.right <= dr.right + 1 && b.top >= dr.top - 1 && b.bottom <= dr.bottom + 1);
  // Enter sits left of Esc, and Esc is the smaller key
  const ek = key("ent"), xk = key("esc"), order = ek.right <= xk.left + 1 && xk.width < ek.width;
  const box = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(",");
  return { cross, small, spill: spill.slice(0, 12), apart, inside, order, scr: Math.round(sr.height),
    wide: document.documentElement.scrollWidth <= innerWidth, fits: dr.bottom + scrollY <= innerHeight + 1,
    map: { win: innerWidth + "x" + innerHeight, device: box(dr), screen: box(sr), pad: box(pad), enter: box(ek), esc: box(xk) } };
};

test("Pocket Starla opens from the corner on the original keychain, with six screens and her thought bubble", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, SKY);
  const fab = page.locator("#pocket-fab");
  // the corner button is a tiny keychain: loop, screen, cross pad and two round keys
  await expect(fab.locator(".pk-fab-dev .pk-fab-loop")).toHaveCount(1);
  await expect(fab.locator(".pk-fab-pad")).toHaveCount(1);
  await expect(fab).toHaveAttribute("aria-label", "Pocket Starla, 4 missions to do");
  await fab.click();
  // she opens in a panel at the side, like Amp's: the rest of Raeomatic stays in view
  await expect(page.locator("#pkp-h")).toHaveText("Pocket Starla");
  await expect(page.locator(".wrap")).toBeVisible();
  await expect(page.locator("#sheet")).toBeHidden();
  await expect(page.locator("#pk .pk-device")).toHaveClass(/is-clear/);
  await expect(page.locator("#pk .pk-device .chip")).toHaveCount(1);
  expect(await page.locator("#pk .pk-mi").evaluateAll(a => a.map(x => x.dataset.v))).toEqual(TABS);
  await expect(page.locator("#pk .pk-key")).toHaveCount(6);
  expect(await page.locator("#pk .pk-key").evaluateAll(a => a.map(k => k.getAttribute("aria-label").split(":")[0]))).toEqual(["Up", "Left", "Right", "Down", "Enter", "Escape"]);
  await expect(page.locator("#pk .pk-mark")).toHaveText("Pocket Starla");
  // home: her name plate, her three meters and what she's thinking about next
  await expect(page.locator("#pk .pk-plate")).toHaveText("STARLA · LV 1");
  await expect(page.locator('#pk .pk-scr [role="meter"]')).toHaveCount(3);
  await expect(page.locator("#pk .bub")).toHaveAttribute("aria-label", /I’m thinking about/);

  // every screen is the same size, fits the window, and the keychain passes a careful look
  const looks = [];
  for (const t of TABS){ await tab(page, t); looks.push(Object.assign({ at: t }, await page.evaluate(keyAudit))); }
  const all = JSON.stringify(looks.map(x => ({ at: x.at, map: x.map, scr: x.scr })));
  expect(looks.every(x => x.cross && x.apart && x.inside && x.order && x.wide && x.fits), "layout " + JSON.stringify(looks.map(({ small, spill, ...x }) => x))).toBe(true);
  expect(looks.flatMap(x => x.small.map(s => x.at + ": " + s)), "big enough to tap " + all).toEqual([]);
  expect(looks.flatMap(x => x.spill.map(s => x.at + ": " + s)), "no words spill out " + all).toEqual([]);
  expect(new Set(looks.map(x => x.scr)).size, all).toBe(1);
  // a short window still fits
  await page.setViewportSize({ width: 390, height: 667 });
  await tab(page, "home");
  const short = await page.evaluate(keyAudit);
  expect(short.fits && short.wide && short.cross, JSON.stringify(short)).toBe(true);
  expect(errs).toEqual([]);
});

test("Snacks feed the quiz, past-due work turns in for any points, and missions tick", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, SKY);
  await page.locator("#pocket-fab").click();

  // a snack is a note in the sky
  await tab(page, "snack");
  await page.locator("#f-title").fill("Butterfly light");
  await page.locator("#f-body").fill("A soft shadow under the nose");
  await page.locator('#pk [data-a="feed"]').click();
  expect(await page.evaluate(() => S.snacks.map(s => s.title))).toEqual(["Butterfly light"]);

  // the quiz asks about it
  await tab(page, "quiz");
  await page.locator('#pk [data-a="qstart"]').first().click();
  await expect(page.locator('#pk [data-a="qpick"], #pk [data-a="qshow"], #pk [data-a="qorder"]').first()).toBeVisible();

  // past-due work is only tagged "Past due", and turns in for 0 points
  await tab(page, "due");
  await expect(page.locator("#pk .tag")).toHaveText(["Past due"]);
  await page.locator('#pk [data-a="turnopen"]').click();
  await expect(page.locator("#pts-q-1")).toBeFocused();
  await page.locator('#pk [data-a="turnin"]').click();
  expect(await page.evaluate(() => { const q = S.courses[0].quests[0]; return [q.done, q.score]; })).toEqual([true, 0]);
  // her message shows on the screen itself, with no strip under it
  await expect(page.locator("#pk .pk-scr .pk-msg")).toContainText("Turned in! 0 of 50 points.");
  await expect(page.locator("#pk .pk-line")).toHaveCount(0);

  // missions: the snack and the turn-in ticked theirs; study is logged right here; one is ticked by hand; and an own goal
  await tab(page, "mis");
  const box = v => page.locator(`#pk [data-a="mistick"][data-v="${v}"]`);
  await expect(box("snack")).toHaveAttribute("aria-checked", "true");
  await expect(box("star")).toHaveAttribute("aria-checked", "true");
  await page.locator('#pk [data-a="studyopen"]').click();
  await page.locator("#st-min").fill("30");
  await page.locator('#pk [data-a="studylog"]').click();
  expect(await page.evaluate(() => S.study.map(e => [e.hours, e.note]))).toEqual([[0.5, "Logged in Pocket Starla"]]);
  await expect(box("study")).toHaveAttribute("aria-checked", "true");
  await box("quiz").click();
  await expect(box("quiz")).toHaveAttribute("aria-checked", "true");
  await page.locator("#own-in").fill("Watch one film with the sound off");
  await page.locator("#own-in").press("Enter");
  await expect(page.locator('#pk [data-a="owntick"]')).toHaveCount(1);
  await page.locator('#pk [data-a="owntick"]').click();
  expect(await page.evaluate(() => [pocket().all, pocket().own[0].done])).toEqual([true, true]);
  await expect(page.locator("#pocket-fab")).toHaveAttribute("aria-label", "Pocket Starla");

  // My Sky: the sky picker reads "Sky" over the sky's name, and each galaxy's name sits above its bar
  await tab(page, "prog");
  await expect(page.locator("#pk .pickb .pkt .pkl")).toHaveText("Sky");
  await expect(page.locator("#pk .pickb .pkt b")).toHaveText("Gaffer");
  await expect(page.locator("#pk .grow .gname + .pbar")).toHaveCount(1);
  await page.locator("#pk .pickb").click();
  await expect(page.locator("#pk .picko")).toHaveCount(1);
  await page.locator("#pk .picko").click();
  await expect(page.locator("#pk")).not.toContainText("Showing");
  await expect(page.locator("#pk .pk-scr")).toContainText("Turned in Light a portrait, 0 of 50");
  expect(errs).toEqual([]);
});

test("The menu sets her case and her name; the device stays Pocket Starla", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, SKY);
  await page.locator("#pocket-fab").click();
  const tog = page.locator("#pkp-bar .dtog"), fold = v => page.locator(`#pk .dsec[data-v="${v}"]`);
  await expect(tog).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#pk-dockp")).toBeHidden();
  // the Menu opens over the keychain, which keeps its size
  const before = await page.locator("#pk .pk-device").boundingBox();
  // it sits in the bar at the top, just left of Close, and nothing is left at the foot
  expect(await page.locator("#pkp-bar [data-a]").evaluateAll(a => a.map(x => x.dataset.a))).toEqual(["pin", "page", "dock-toggle", "close"]);
  await expect(page.locator("#pk .dtog")).toHaveCount(0);
  const pop = async () => { const a = await page.locator("#pk-dockp").boundingBox(), b = await page.locator("#pkp .pkp-b").boundingBox(); return a.y >= b.y && a.y + a.height <= b.y + b.height + 1; };
  await tog.click();
  await expect(tog).toHaveAttribute("aria-expanded", "true");
  await expect(tog).toBeFocused();
  for (const v of ["about", "case", "name"]){ await fold(v).click(); expect(await page.locator("#pk .pk-device").boundingBox(), v).toEqual(before); expect(await pop(), v).toBe(true); await fold(v).click(); }
  expect(await page.locator("#pk .pk-device").boundingBox()).toEqual(before);
  // About, Case and Her name fold open one at a time; there's no Home link
  expect(await page.locator("#pk .dsec").evaluateAll(a => a.map(x => x.dataset.v))).toEqual(["about", "case", "name"]);
  await expect(page.locator('#pk [data-a="dock"][data-v="home"]')).toHaveCount(0);
  // the two links sit side by side at the foot of the Menu
  const out = page.locator("#pk .pk-out a");
  await expect(out).toHaveText(["Starla on GitHub", "Thank Volta"]);
  await expect(out.first()).toHaveAttribute("href", "https://github.com/voltarae/raeomatic");
  await expect(out.last()).toHaveAttribute("href", "https://voltarae.com/pay/?for=thanks");
  const [a, b] = await out.evaluateAll(l => l.map(e => e.getBoundingClientRect().toJSON()));
  expect(Math.abs(a.top - b.top) < 2 && a.right <= b.left + 1, JSON.stringify([a, b])).toBe(true);

  // a solid teal case, then clear again; it's kept with the sky
  await fold("case").click();
  await page.locator("#case-clear").uncheck();
  await expect(page.locator("#pk .pk-device")).not.toHaveClass(/is-clear/);
  await page.locator('#pk input[name="case-color"][value="teal"]').check();
  await expect(page.locator("#pk .pk-device")).toHaveClass(/s-teal/);
  await page.locator("#case-clear").check();
  await expect(page.locator("#pk .pk-device")).toHaveClass(/is-clear c-teal/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("goal-galaxy-v1")).orbit.pocket);
  expect([saved.color, saved.clear]).toEqual(["teal", true]);

  // rename her: her plate shows her full name and level, and the device keeps its own name
  await fold("name").click();
  await expect(page.locator("#pk-sec-case")).toBeHidden();
  await expect(page.locator("#pk-name")).toHaveValue("Starla");
  await page.locator("#pk-name").fill("Nova Star");
  await page.locator("#pk-name").press("Enter");
  expect(await page.evaluate(() => ON())).toBe("Nova Star");
  await tog.click();
  await tab(page, "home");
  await expect(page.locator("#pk .pk-plate")).toHaveText("NOVA STAR · LV 1");
  await expect(page.locator("#pk .pk-mark")).toHaveText("Pocket Starla");
  await expect(page.locator("#pkp-h")).toHaveText("Pocket Starla");
  // an empty name goes back to Starla
  await tog.click();
  await page.locator("#pk-name").fill("");
  await page.locator('#pk [data-a="rename"]').click();
  expect(await page.evaluate(() => [ON(), "name" in S.orbit])).toEqual(["Starla", false]);

  // About folds open in the menu and says what moves each meter; pressed again, it folds away
  const ab = fold("about");
  await expect(ab).toHaveAttribute("aria-expanded", "false");
  await ab.click();
  await expect(ab).toHaveAttribute("aria-expanded", "true");
  await expect(ab).toBeFocused();
  for (const w of ["Fuel", "Fun", "Rest", "Goes up when"]) await expect(page.locator("#pk-sec-about")).toContainText(w);
  await ab.click();
  await expect(page.locator("#pk-sec-about")).toBeHidden();
  expect(errs).toEqual([]);
});

test("The Starla page explains Pocket Starla and her meters, and the keys work like the keychain's", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, SKY);
  await page.locator('.views [data-view="orbit"]').click();
  const about = page.locator(".orb-pocket");
  await expect(about.locator("summary")).toHaveText("What is Pocket Starla?");
  await about.locator("summary").click();
  for (const w of ["Fuel", "Fun", "Rest"]) await expect(about).toContainText(w);
  await expect(page.locator('[data-orb="pocket"]')).toHaveText(["Pocket Starla", "Open Pocket Starla"]);
  await about.locator('[data-orb="pocket"]').click();
  await expect(page.locator("#pkp-h")).toHaveText("Pocket Starla");

  // Right changes the screen (the address stays: #pocket is her own page); the pad's Left goes back; Escape comes home, then closes
  await page.locator("#pk .pk-scr").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#pk .pk-mi.sel")).toHaveAttribute("data-v", "snack");
  expect(new URL(page.url()).hash).toBe("");
  await page.locator('#pk [data-k="prev"]').click();
  await expect(page.locator("#pk .pk-mi.sel")).toHaveAttribute("data-v", "home");
  await page.locator('#pk [data-k="prev"]').click();
  await expect(page.locator("#pk .pk-mi.sel")).toHaveAttribute("data-v", "prog");
  await page.keyboard.press("Escape");
  await expect(page.locator("#pk .pk-mi.sel")).toHaveAttribute("data-v", "home");
  await expect(page.locator("#pkp")).toBeVisible();
  await page.locator('#pk [data-k="esc"]').click();
  await expect(page.locator("#pkp")).toBeHidden();
  await expect(page.locator('[data-orb="pocket"]').last()).toBeFocused();

  // a bookmark opens her own page on its screen: only the keychain, filling the window, for a small screen that shows just her
  await page.goto("./#pocket-mis");
  await expect(page.locator("body")).toHaveClass(/pk-page/);
  await expect(page.locator("#pk .pk-mi.sel")).toHaveAttribute("data-v", "mis");
  await expect(page.locator(".wrap")).toBeHidden();
  await expect(page.locator("#pkp-bar > :visible")).toHaveText(["Menu"]);       // only her Menu, at the top
  const win = await page.evaluate(() => [innerWidth, innerHeight]), dev = await page.locator("#pk .pk-device").boundingBox();
  expect(dev.height > win[1] * .6, JSON.stringify([win, dev])).toBe(true);
  // the keys work with nothing focused, and Escape never closes her own page
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#pk .pk-mi.sel")).toHaveAttribute("data-v", "prog");
  await expect(page).toHaveURL(/#pocket-prog$/);
  // Escape comes back to her home screen and, pressed again, still never closes her own page
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await expect(page.locator("#pk .pk-mi.sel")).toHaveAttribute("data-v", "home");
  await expect(page.locator("#pkp")).toBeVisible();
  await page.locator("#pkp-bar .dtog").click();
  await expect(page.locator('#pk [data-a="book"]')).toHaveAttribute("href", /#pocket$/);
  // her Menu has the way back to Raeomatic
  await page.locator('#pk [data-a="leavepage"]').click();
  await expect(page.locator("body")).not.toHaveClass(/pk-page/);
  await expect(page.locator(".wrap")).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
  expect(errs).toEqual([]);
});

test("She can be locked open: she stays on every tab and the next time Raeomatic opens", async ({ page }) => {
  const errs = errorsOf(page);
  await plant(page, SKY);
  await page.locator("#pocket-fab").click();
  const pin = page.locator('#pkp [data-a="pin"]');
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await page.locator('.views [data-view="classes"]').click();
  await expect(page.locator("#pkp")).toBeVisible();
  await page.locator('#pk [data-k="esc"]').click();
  await expect(page.locator("#pkp")).toBeVisible();
  await expect(page.locator("#pk .pk-msg")).toContainText("locked open");
  await page.reload();
  await expect(page.locator("#pkp")).toBeVisible();
  // Close closes her and lets her go
  await page.locator('#pkp [data-a="close"]').click();
  await expect(page.locator("#pkp")).toBeHidden();
  await page.reload();
  await expect(page.locator("#pkp")).toBeHidden();
  expect(errs).toEqual([]);
});

test("Build and Save tuck her away when she isn't locked, and open to her left when she is", async ({ page }) => {
  const errs = errorsOf(page);
  await page.setViewportSize({ width: 1180, height: 820 });
  await plant(page, SKY);
  const pkp = page.locator("#pkp"), sheet = page.locator("#sheet"), card = page.locator("#sheet .sheet-card");
  for (const v of ["guide", "file"]){
    await page.locator("#pocket-fab").click();
    await page.locator(`.views [data-view="${v}"]`).click();
    await expect(card).toBeVisible();
    await expect(pkp).toBeHidden();
    await expect(page.locator("#pocket-fab")).toBeVisible();
    await expect(page.locator("#sheet-h")).toBeFocused();
    await page.locator("#sheet .back").click();
  }
  await page.locator("#pocket-fab").click();
  await page.locator('#pkp [data-a="pin"]').click();
  for (const width of [1366, 1180, 1024, 820]) for (const v of ["guide", "file"]){
    await page.setViewportSize({ width, height: 820 });
    await page.locator(`.views [data-view="${v}"]`).click();
    await expect(pkp).toBeVisible();
    const s = await card.boundingBox(), p = await pkp.boundingBox();
    expect(s.x >= 0 && s.x + s.width <= p.x, `${v} at ${width}: ${JSON.stringify([s, p])}`).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${v} at ${width}`).toBe(true);
    await page.locator("#sheet .back").click();
  }
  await expect(sheet).toBeHidden();
  expect(errs).toEqual([]);
});
