// The WordPress plugin (selfhost/wordpress/starmatic-saves), end to end on a throwaway WordPress (run-wp.sh).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const SITE = process.env.SITE, WP = process.env.WP_ROOT;
const API = SITE + '/index.php?rest_route=/starmatic/v1/';
const APP = SITE + '/wp-content/plugins/starmatic-saves/app/';
const decode = s => s.replace(/&amp;|&#038;/g, '&');
const sky = (title, n = 1) => ({ goalGalaxy: 1, goal: { title, why: '' }, galaxies: Array.from({ length: n }, (_, i) => ({ id: 'g' + i, name: 'G' + i, outcomes: [] })), snacks: [], orbit: { name: 'Starla', xp: 3 } });

function browser() {
  const jar = new Map();
  const go = async (url, opts = {}) => {
    const headers = Object.assign({}, opts.headers || {});
    if (jar.size) headers.Cookie = [...jar].map(([k, v]) => k + '=' + v).join('; ');
    const r = await fetch(url.startsWith('http') ? url : SITE + url, { redirect: 'manual', ...opts, headers });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (!v || /expires=Thu, 01 Jan 1970|deleted/i.test(c)) jar.delete(k); else jar.set(k, v); }
    return r;
  };
  const login = async (user, pass) => {
    await go('/wp-login.php');
    const r = await go('/wp-login.php', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: 'wordpress_test_cookie=WP%20Cookie%20check' }, body: new URLSearchParams({ log: user, pwd: pass, testcookie: '1', 'wp-submit': 'Log In' }).toString() });
    assert.equal(r.status, 302, 'logged in');
  };
  return { go, login };
}
async function game(token, method, path, body) {
  const r = await fetch(API + path, { method, headers: { 'X-Starmatic-Token': token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
}
async function connect(b, ret, device) {
  const q = new URLSearchParams({ starmatic: 'connect', return: ret, state: 'abc123', device });
  let page = await (await b.go('/index.php?' + q)).text();
  assert.match(page, /Connect Raeomatic\?/);
  const n = /name="n" value="([^"]+)"/.exec(page)[1];
  const r = await b.go('/index.php?starmatic=connect', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ n, return: ret, state: 'abc123', device }).toString() });
  assert.equal(r.status, 303);
  return r.headers.get('location');
}

const owner = browser(), guest = browser();
let token = '', id = 0;

test('the plugin has its own copy of the game, set up to save to this site', async () => {
  const r = await fetch(APP);
  assert.equal(r.status, 200);
  const page = await r.text();
  assert.match(page, /window\.STARMATIC_SERVER = \{/);
  assert.match(page, /\/index\.php\?starmatic=connect/);
  assert.ok(page.indexOf('STARMATIC_SERVER') < page.indexOf('"use strict"'));
});

test('connecting needs a WordPress login and a yes, and only goes back to known copies of the game', async () => {
  let r = await owner.go('/index.php?' + new URLSearchParams({ starmatic: 'connect', return: 'https://evil.example/', state: 'abc' }));
  assert.match(await r.text(), /That link doesn't work/);
  r = await owner.go('/index.php?' + new URLSearchParams({ starmatic: 'connect', return: APP, state: 'abc', device: 'iPad' }));
  assert.equal(r.status, 302);
  assert.match(r.headers.get('location'), /wp-login\.php\?redirect_to=/);
  await owner.login('owner', 'owner-pass-1');
  const to = await connect(owner, APP, 'iPad, Safari');
  assert.ok(to.startsWith(APP + '#'), to);
  const h = new URLSearchParams(to.split('#')[1]);
  assert.equal(h.get('stm_state'), 'abc123');
  assert.equal(h.get('stm_name'), 'owner');
  token = h.get('stm_token');
  assert.match(token, /^\d+\.[0-9a-f]{8}\.[0-9a-f]{48}$/);
});

test('with the pass the game saves, opens and checks skies; a stale save gets the newer copy', async () => {
  let r = await game(token, 'GET', 'me');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.skies, []);
  r = await game(token, 'POST', 'skies', { title: 'Gaffer', data: sky('Gaffer', 2) });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  id = r.body.id;
  assert.equal(r.body.device, 'iPad, Safari');
  r = await game(token, 'PUT', 'skies/' + id, { data: sky('Gaffer', 3), base: 1 });
  assert.equal(r.body.rev, 2);
  r = await game(token, 'PUT', 'skies/' + id, { data: sky('Gaffer', 1), base: 1 });
  assert.equal(r.status, 409);
  assert.equal(r.body.sky.data.galaxies.length, 3);
  r = await game(token, 'GET', 'skies/' + id + '&meta=1');
  assert.equal(r.body.data, undefined);
  assert.equal((await game(token.replace(/.$/, c => c === '0' ? '1' : '0'), 'GET', 'me')).status, 401);
  const pre = await fetch(API + 'me', { method: 'OPTIONS', headers: { Origin: 'https://you.example', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'x-starmatic-token' } });
  assert.match(pre.headers.get('access-control-allow-headers') || '', /X-Starmatic-Token/i);
});

test('the sky files can\'t be read from the web', async () => {
  const up = WP + '/wp-content/uploads/';
  const dir = readdirSync(up).find(f => f.startsWith('starmatic-saves-'));
  assert.match(dir, /^starmatic-saves-[0-9a-f]{16}$/);
  const files = readdirSync(up + dir, { recursive: true }).map(String).filter(f => f.endsWith('.php'));
  assert.ok(files.some(f => /sky-\d+\.php$/.test(f)));
  for (const f of files) {
    assert.ok(readFileSync(up + dir + '/' + f, 'utf8').startsWith('<?php http_response_code(404); exit; ?>'), f);
    const r = await fetch(`${SITE}/wp-content/uploads/${dir}/${f}`);
    assert.equal(r.status, 404, f);
    assert.doesNotMatch(await r.text(), /Gaffer/);
  }
});

test('by default only administrators can keep skies; the setting opens it to every account', async () => {
  await guest.login('guest', 'guest-pass-1');
  let page = await (await guest.go('/index.php?' + new URLSearchParams({ starmatic: 'connect', return: APP, state: 'abc', device: 'Phone' }))).text();
  assert.match(page, /Not this account/);
  execFileSync('php', ['-r', `$_SERVER['HTTP_HOST']='${new URL(SITE).host}'; require getenv('WP_ROOT').'/wp-load.php'; update_option('stmsv', array('who' => 'everyone', 'games' => '', 'max' => 50));`], { env: process.env });
  const to = await connect(guest, APP, 'Phone');
  const t = new URLSearchParams(to.split('#')[1]).get('stm_token');
  const r = await game(t, 'GET', 'me');
  assert.equal(r.body.name, 'Guest');
  assert.deepEqual(r.body.skies, [], 'each account sees only its own skies');
  assert.equal((await game(t, 'GET', 'skies/' + id)).status, 404);
});

test('the Profile page lists skies and devices, downloads a sky, deletes it and signs a device out', async () => {
  let page = await (await owner.go('/wp-admin/profile.php')).text();
  assert.match(page, /<h2 id="starmatic">Raeomatic skies<\/h2>/);
  assert.match(page, /<b>Gaffer<\/b>/);
  assert.match(page, /iPad, Safari/);
  const get = decode(/href="([^"]*do=get[^"]*)"/.exec(page)[1]);
  let r = await owner.go(get);
  assert.equal(JSON.parse(await r.text()).galaxies.length, 3);
  assert.equal((await guest.go(get)).status, 403, 'another account can\'t use the link');
  r = await owner.go(decode(/href="([^"]*do=del[^"]*)"/.exec(page)[1]));
  assert.equal(r.status, 302);
  assert.equal((await game(token, 'GET', 'skies/' + id)).status, 404);
  page = await (await owner.go('/wp-admin/profile.php')).text();
  await owner.go(decode(/href="([^"]*do=out[^"]*)"/.exec(page)[1]));
  assert.equal((await game(token, 'GET', 'me')).status, 401, 'the signed-out device can\'t save any more');
});
