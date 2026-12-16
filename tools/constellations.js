#!/usr/bin/env node
// Constellations: shared learning maps for Raeomatic.
//
// Every file in constellations/ (except ones starting with "_", like the template) is one Constellation.
// This script checks each one and writes constellations/index.json, the list the game shows on its shelf.
//
//   node tools/constellations.js           check every file and rewrite index.json
//   node tools/constellations.js --check   check every file; say whether index.json is up to date (changes nothing)
//
// The rules here are the same ones the game uses when it reads a Constellation (readConstellation() in
// index.html), plus a few that only matter for the shared library: the file name matches the id, no pictures
// (they make the file too big for everyone), and the file stays under MAX_BYTES.
"use strict";
const fs = require("fs"), path = require("path");

const DIR = path.resolve(__dirname, "..", "constellations");
const INDEX = path.join(DIR, "index.json");
const MAX_BYTES = 200 * 1024;
const COLORS = ["Teal", "Blue", "Pink", "Violet", "Orange", "Green"];
const SNACK_TYPES = ["fact", "term", "list", "steps", "formula", "person", "date", "think"];   // "picture" is left out of the library
const LICENSES = ["CC-BY-SA-4.0", "CC-BY-4.0", "CC0-1.0"];
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TOP = ["starmaticConstellation", "id", "title", "summary", "by", "link", "license", "version", "emoji", "color", "tags", "goal", "galaxies", "snacks"];

// Check one Constellation. Returns a list of problems in plain words (empty when it's fine).
function check(c, fileName){
  const bad = [], say = m => bad.push(m);
  const str = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
  if (!c || typeof c !== "object" || Array.isArray(c)) return ["The file isn't a JSON object."];
  if (c.starmaticConstellation !== 1) say('It needs "starmaticConstellation": 1 at the top.');
  for (const k of Object.keys(c)) if (!TOP.includes(k)) say(`"${k}" isn't something a Constellation has. Remove it (or check the spelling).`);
  if (typeof c.id !== "string" || !ID.test(c.id) || c.id.length > 60) say('"id" must be lowercase letters, numbers and dashes, like "intro-to-lighting" (60 at most).');
  else if (fileName && fileName !== c.id + ".json") say(`The file is called ${fileName} but its id is "${c.id}". Name the file ${c.id}.json.`);
  if (!str(c.title, 80)) say('"title" is needed, 80 characters at most.');
  if (!str(c.summary, 300)) say('"summary" is needed: a sentence or two about what you\'ll learn, 300 characters at most.');
  if (!str(c.by, 60)) say('"by" is needed: your name or GitHub name, 60 characters at most.');
  if (c.link != null && !(typeof c.link === "string" && /^https:\/\/[^\s"<>]+$/.test(c.link) && c.link.length <= 200)) say('"link" must be a web address starting with https://');
  if (!LICENSES.includes(c.license)) say(`"license" must be one of ${LICENSES.join(", ")}.`);
  if (!(Number.isInteger(c.version) && c.version >= 1)) say('"version" must be a whole number, 1 or more. Raise it when you update the Constellation.');
  if (c.emoji != null && !str(c.emoji, 8)) say('"emoji" must be one emoji.');
  if (c.color != null && !COLORS.includes(c.color)) say(`"color" must be one of ${COLORS.join(", ")}.`);
  if (c.tags != null && !(Array.isArray(c.tags) && c.tags.length <= 8 && c.tags.every(t => str(t, 24)))) say('"tags" must be a list of up to 8 short words.');
  if (!c.goal || !str(c.goal.title, 120)) say('"goal" needs a "title": what someone can become or do by the end.');
  else if (c.goal.why != null && (typeof c.goal.why !== "string" || c.goal.why.length > 400)) say('"goal.why" must be text, 400 characters at most.');

  const gals = Array.isArray(c.galaxies) ? c.galaxies : [];
  if (!gals.length || gals.length > 30) say('"galaxies" must list 1 to 30 galaxies.');
  const gids = new Set();
  gals.forEach((g, i) => {
    const at = `Galaxy ${i + 1}${g && typeof g.name === "string" ? ` (${g.name})` : ""}`;
    if (!g || typeof g !== "object"){ say(`${at} isn't an object.`); return; }
    if (typeof g.id !== "string" || !ID.test(g.id) || g.id.length > 40) say(`${at}: "id" must be lowercase letters, numbers and dashes.`);
    else if (gids.has(g.id)) say(`${at}: another galaxy already has the id "${g.id}".`);
    else gids.add(g.id);
    if (!str(g.name, 60)) say(`${at}: "name" is needed, 60 characters at most.`);
    if (g.emoji != null && !str(g.emoji, 8)) say(`${at}: "emoji" must be one emoji.`);
    if (g.color != null && !COLORS.includes(g.color)) say(`${at}: "color" must be one of ${COLORS.join(", ")}.`);
    if (g.target != null && !(Number.isInteger(g.target) && g.target >= 1 && g.target <= 100)) say(`${at}: "target" must be a level from 1 to 100.`);
    const stars = Array.isArray(g.stars) ? g.stars : [];
    if (!stars.length || stars.length > 40) say(`${at}: "stars" must list 1 to 40 things you'll be able to do.`);
    if (stars.some(s => !str(s, 200))) say(`${at}: every star must be text, 200 characters at most.`);
    if (new Set(stars.map(s => String(s).trim().toLowerCase())).size !== stars.length) say(`${at}: two stars say the same thing.`);
    for (const k of Object.keys(g)) if (!["id", "name", "emoji", "color", "target", "after", "stars"].includes(k)) say(`${at}: "${k}" isn't something a galaxy has.`);
  });
  gals.forEach((g, i) => {
    if (!g || g.after == null) return;
    const a = g.after;
    if (typeof a !== "object" || !gids.has(a.galaxy) || a.galaxy === g.id) say(`Galaxy ${i + 1}: "after" must name another galaxy's id, like {"galaxy": "basics", "level": 5}.`);
    else if (!(Number.isInteger(a.level) && a.level >= 1 && a.level <= 100)) say(`Galaxy ${i + 1}: "after.level" must be a level from 1 to 100.`);
  });
  // no circles: following "after" from any galaxy must end
  for (const g of gals){ let at = g, n = 0; while (at && at.after && n++ <= gals.length) at = gals.find(x => x && x.id === at.after.galaxy);
    if (n > gals.length){ say(`The galaxies' "after" links go round in a circle, so none of them could open.`); break; } }

  const snacks = c.snacks == null ? [] : c.snacks;
  if (!Array.isArray(snacks) || snacks.length > 300) say('"snacks" must be a list of up to 300 snacks for the star bot.');
  else snacks.forEach((s, i) => {
    const at = `Snack ${i + 1}${s && typeof s.title === "string" ? ` (${s.title})` : ""}`;
    if (!s || typeof s !== "object"){ say(`${at} isn't an object.`); return; }
    if (s.type === "picture"){ say(`${at}: picture snacks can't go in the shared library (they make the file too big). Leave it out.`); return; }
    if (!SNACK_TYPES.includes(s.type)) say(`${at}: "type" must be one of ${SNACK_TYPES.join(", ")}.`);
    if (!gids.has(s.galaxy)) say(`${at}: "galaxy" must be the id of one of this Constellation's galaxies.`);
    if (!str(s.title, 120)) say(`${at}: "title" is needed, 120 characters at most.`);
    if (s.type === "list" || s.type === "steps"){ if (!(Array.isArray(s.items) && s.items.length >= 2 && s.items.length <= 20 && s.items.every(x => str(x, 200)))) say(`${at}: "items" must list 2 to 20 points.`); }
    else if (s.type === "date"){ if (!(typeof s.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.date))) say(`${at}: "date" must look like 1969-07-20.`); }
    else if (SNACK_TYPES.includes(s.type) && !str(s.body, 600)) say(`${at}: "body" is needed, 600 characters at most.`);
    for (const k of Object.keys(s)) if (!["type", "galaxy", "title", "body", "items", "date", "note"].includes(k)) say(`${at}: "${k}" isn't something a snack has.`);
  });
  return bad;
}

// The shelf's entry for one Constellation (what the game lists before it opens the whole file).
function entry(c){
  const n = c.galaxies.reduce((s, g) => s + g.stars.length, 0);
  return {id:c.id, title:c.title, summary:c.summary, by:c.by, emoji:c.emoji || "✨", color:c.color || "Teal", tags:c.tags || [],
    version:c.version, license:c.license, galaxies:c.galaxies.length, stars:n, snacks:(c.snacks || []).length, file:c.id + ".json"};
}

// Read every Constellation in the folder. Returns {ok: [constellation], problems: {file: [problem]}}.
function readAll(dir = DIR){
  const ok = [], problems = {};
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".json") && f !== "index.json" && !f.startsWith("_")).sort() : [];
  for (const f of files){
    const raw = fs.readFileSync(path.join(dir, f));
    if (raw.length > MAX_BYTES){ problems[f] = [`The file is ${Math.round(raw.length / 1024)} KB; the library takes files up to ${MAX_BYTES / 1024} KB.`]; continue; }
    let c; try { c = JSON.parse(raw.toString("utf8")); } catch(err){ problems[f] = [`It isn't valid JSON: ${err.message}`]; continue; }
    const bad = check(c, f);
    if (bad.length) problems[f] = bad; else ok.push(c);
  }
  return {ok, problems};
}
const indexOf = list => ({starmaticLibrary:1, constellations:list.map(entry).sort((a, b) => a.title.localeCompare(b.title, "en"))});
const indexText = list => JSON.stringify(indexOf(list), null, 2) + "\n";

module.exports = {check, entry, readAll, indexOf, indexText, DIR, INDEX, MAX_BYTES};

if (require.main === module){
  const only = process.argv.includes("--check");
  const {ok, problems} = readAll();
  for (const [f, list] of Object.entries(problems)){ console.log(`✗ constellations/${f}`); for (const p of list) console.log(`    ${p}`); }
  for (const c of ok) console.log(`✓ constellations/${c.id}.json  ${c.title}`);
  const want = indexText(ok), have = fs.existsSync(INDEX) ? fs.readFileSync(INDEX, "utf8") : "";
  if (only) console.log(want === have ? "index.json is up to date." : "index.json is out of date. It's rebuilt by itself after a merge (or run: node tools/constellations.js).");
  else if (want !== have){ fs.writeFileSync(INDEX, want); console.log("Wrote constellations/index.json"); }
  else console.log("index.json was already up to date.");
  process.exit(Object.keys(problems).length ? 1 : 0);
}
