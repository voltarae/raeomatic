// Raeomatic's own accounts (server/raeomatic-accounts), end to end on a throwaway WordPress (run.sh).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SITE = process.env.SITE, WP = process.env.WP_ROOT;
const API = SITE + '/index.php?rest_route=/raeomatic/v1/';
const SKIES = SITE + '/index.php?rest_route=/starmatic/v1/';
const MAIL = WP + '/wp-content/test-mail/';
const decode = s => s.replace(/&amp;|&#038;/g, '&');
const sky = title => ({ goalGalaxy: 1, goal: { title, why: '' }, galaxies: [{ id: 'g1', name: 'Lighting', outcomes: [] }], snacks: [], orbit: { name: 'Starla', xp: 3 } });

/** A tiny browser: keeps cookies, doesn't follow redirects. */
function browser() {
  const jar = new Map();
  const go = async (url, opts = {}) => {
    const headers = Object.assign({}, opts.headers || {});
    if (jar.size) headers.Cookie = [...jar].map(([k, v]) => k + '=' + v).join('; ');
    const r = await fetch(url.startsWith('http') ? url : SITE + url, { redirect: 'manual', ...opts, headers });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (!v || /expires=Thu, 01 Jan 1970|deleted/i.test(c)) jar.delete(k); else jar.set(k, v); }
    return r;
  };
  const json = async (method, path, body, nonce) => {
    const r = await go(API + path, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, nonce ? { 'X-WP-Nonce': nonce } : {}), body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { go, json };
}
const year = new Date().getUTCFullYear();

test('the account pages are in Raeomatic\'s look, and the front page is still the game', async () => {
  const b = browser();
  for (const p of ['login', 'join', 'privacy']) {
    const r = await b.go('/index.php?raeo=' + p);
    assert.equal(r.status, 200, p);
    const html = await r.text();
    assert.match(html, /Rae-o-matic/); assert.match(html, /Bebas Neue/); assert.doesNotMatch(html, /Volta's Arcade|Volta&#039;s Arcade/);
  }
  const join = await (await b.go('/index.php?raeo=join')).text();
  assert.match(join, /When were you born\?/); assert.match(join, /id="kid"/); assert.match(join, /aren\\?'t kept|aren't kept/);
  const front = await (await b.go('/')).text();
  assert.match(front, /<title>Raeomatic<\/title>/);
  // a player who isn't logged in goes from the account page to log in
  const acct = await b.go('/index.php?raeo=account');
  assert.equal(acct.status, 302); assert.match(decode(acct.headers.get('location')), /raeo=login/);
});

test('sign-up asks the birth month and year first; under 13 gets no account and nothing is kept', async () => {
  const kid = browser();
  let r = await kid.json('POST', 'join/age', { month: 1, year: year - 9 });
  assert.equal(r.status, 200); assert.equal(r.body.kid, true); assert.equal(r.body.agePass, undefined); assert.equal(r.body.kids, 'none');
  r = await kid.json('POST', 'join/age', { month: 0, year: 1990 });
  assert.equal(r.status, 400); assert.equal(r.body.code, 'raeo_age');
  // without the pass from the first step, or with a made-up one, nothing goes further
  r = await kid.json('POST', 'join/start', { name: 'Kid', email: 'kid@example.com', took: 4000 });
  assert.equal(r.body.code, 'raeo_age');
  r = await kid.json('POST', 'join/start', { agePass: Math.floor(Date.now() / 1000) + '.' + 'a'.repeat(32), name: 'Kid', email: 'kid@example.com', took: 4000 });
  assert.equal(r.body.code, 'raeo_age');
  assert.throws(() => readFileSync(MAIL + 'kid@example.com.txt'));
  // someone who turns 13 later this year is still 12 now
  const next = new Date().getUTCMonth() + 2;
  if (next <= 12) { r = await kid.json('POST', 'join/age', { month: next, year: year - 13 }); assert.equal(r.body.kid, true); }
});

test('a player 13 or older makes an account with an emailed code, connects the game and keeps a sky', async () => {
  const b = browser();
  let r = await b.json('POST', 'join/age', { month: 1, year: 1990 });
  assert.equal(r.body.kid, false); const agePass = r.body.agePass;
  r = await b.json('POST', 'join/start', { agePass, name: 'Robin', email: 'robin@example.com', took: 300 });
  assert.equal(r.body.code, 'raeo_bot');                                       // sent the moment the form opened
  r = await b.json('POST', 'join/start', { agePass, name: 'Robin', email: 'robin@example.com', took: 4000 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const mail = readFileSync(MAIL + 'robin@example.com.txt', 'utf8');
  assert.match(mail, /Your Raeomatic code/);
  const code = /\b(\d{6})\b/.exec(mail)[1];
  const done = await b.json('POST', 'join/finish', { pending: r.body.pending, code, password: 'robin-pass-1' });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  // the account page, in Raeomatic's look, with the player's name
  const page = await (await b.go('/index.php?raeo=account')).text();
  assert.match(page, /Hi, Robin!/); assert.match(page, /Your skies/);
  const nonce = /"nonce":"([^"]+)"/.exec(page)[1];
  const me = await b.json('GET', 'me', null, nonce);
  assert.equal(me.body.name, 'Robin'); assert.equal(me.body.playerOnly, true);
  // connect the game on this device: a device pass comes back to the game's own page
  const ret = SITE + '/';
  const q = new URLSearchParams({ raeo: 'skylink', return: ret, state: 'abc123', device: 'iPad · Safari' });
  const ask = await (await b.go('/index.php?' + q)).text();
  assert.match(ask, /Connect Raeomatic\?/);
  const n = /name="n" value="([^"]+)"/.exec(ask)[1];
  const back = await b.go('/index.php?raeo=skylink', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ n, return: ret, state: 'abc123', device: 'iPad · Safari' }).toString() });
  assert.equal(back.status, 303);
  const token = new URLSearchParams(back.headers.get('location').split('#')[1]).get('stm_token');
  assert.ok(token);
  const put = await fetch(SKIES + 'skies', { method: 'POST', headers: { 'X-Starmatic-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Gaffer', data: sky('Gaffer') }) });
  assert.equal(put.status, 201);
  const list = await (await fetch(SKIES + 'skies', { headers: { 'X-Starmatic-Token': token } })).json();
  assert.deepEqual(list.map(s => s.title), ['Gaffer']);
  // a link back to some other site gets no pass
  const bad = await (await b.go('/index.php?' + new URLSearchParams({ raeo: 'skylink', return: 'https://example.com/', state: 'abc123' }))).text();
  assert.match(bad, /That link doesn\\?'t work|That link doesn't work/);
  // download everything, then delete the account and its skies
  const data = await b.json('GET', 'me/export', null, nonce);
  assert.equal(data.body.player, 'Robin'); assert.equal(data.body.raeomatic, 1);
  const gone = await b.json('DELETE', 'me', { current: 'robin-pass-1' }, nonce);
  assert.equal(gone.body.deleted, 'account');
  const after = await fetch(SKIES + 'skies', { headers: { 'X-Starmatic-Token': token } });
  assert.notEqual(after.status, 200);
});
