// The one-file save place (selfhost/php/starmatic-save.php), end to end: PHP's own web server runs a copy of it
// in a throwaway folder, and these calls are the ones the game makes.
// Run: node --test selfhost/test/   (needs PHP 7.4 or newer on the PATH)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, copyFileSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SRC = new URL('../php/starmatic-save.php', import.meta.url).pathname;
const PORT = 8000 + Math.floor(Math.random() * 900);
const SITE = `http://127.0.0.1:${PORT}`;
const FILE = SITE + '/starmatic-save.php';
const API = FILE + '?r=/';
const PASSWORD = 'correct horse battery';
let dir, php;

const sky = (title, n = 1) => ({ goalGalaxy: 1, goal: { title, why: '' }, galaxies: Array.from({ length: n }, (_, i) => ({ id: 'g' + i, name: 'G' + i, outcomes: [] })), snacks: [], orbit: { name: 'Starla', xp: 3 } });
async function call(method, path, body, token) {
  const r = await fetch(API + path, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { 'X-Starmatic-Token': token } : {}), body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) };
}
const form = (fields, cookie) => fetch(FILE, { method: 'POST', redirect: 'manual', headers: Object.assign({ 'Content-Type': 'application/x-www-form-urlencoded' }, cookie ? { Cookie: cookie } : {}), body: new URLSearchParams(fields).toString() });

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'stm-save-'));
  copyFileSync(SRC, join(dir, 'starmatic-save.php'));
  php = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', dir], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(SITE + '/'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
});
after(() => { php.kill(); rmSync(dir, { recursive: true, force: true }); });

test('before it has a password, it saves nothing and walks you through choosing one', async () => {
  assert.equal((await call('POST', 'connect', { password: 'anything', device: 'x' })).status, 503);
  const page = await (await fetch(FILE)).text();
  assert.match(page, /Set up your Raeomatic save place/);
  let r = await (await form({ new: 'short', again: 'short' })).text();
  assert.match(r, /at least 10 characters/);
  r = await (await form({ new: PASSWORD, again: PASSWORD + 'x' })).text();
  assert.match(r, /aren't the same/);
  r = await (await form({ new: PASSWORD, again: PASSWORD })).text();
  const line = /const STARMATIC_PASSWORD_HASH = &#0?39;(\$[^&]+)&#0?39;;/.exec(r);
  assert.ok(line, 'the page gives the line to paste');
  assert.doesNotMatch(r, new RegExp(PASSWORD), 'the password itself is never shown back');
  // the host pastes the line into the file and uploads it again
  const f = join(dir, 'starmatic-save.php');
  writeFileSync(f, readFileSync(f, 'utf8').replace("const STARMATIC_PASSWORD_HASH = '';", `const STARMATIC_PASSWORD_HASH = '${line[1]}';`));
  assert.match(await (await fetch(FILE)).text(), /Type the password to see your skies/);
});

let token = '', id = 0;
test('the password connects a device once, and the device gets its own pass', async () => {
  let r = await call('POST', 'connect', { password: 'wrong one', device: 'iPad, Safari' });
  assert.equal(r.status, 401);
  r = await call('POST', 'connect', { password: PASSWORD, device: 'iPad, Safari' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.name, '127.0.0.1');
  token = r.body.token;
  assert.match(token, /^[0-9a-f]{8}\.[0-9a-f]{48}$/);
  assert.equal((await call('GET', 'me')).status, 401, 'no pass, nothing');
  assert.equal((await call('GET', 'me', null, token.replace(/.$/, c => c === '0' ? '1' : '0'))).status, 401);
  r = await call('GET', 'me', null, token);
  assert.deepEqual(r.body.skies, []);
  assert.equal(r.body.maxSkies, 50);
});

test('it saves, opens and checks skies like an account; a stale save gets the newer copy', async () => {
  let r = await call('POST', 'skies', { title: 'Gaffer', data: sky('Gaffer', 2) }, token);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  id = r.body.id;
  assert.equal(r.body.rev, 1);
  assert.equal(r.body.galaxies, 2);
  assert.equal(r.body.device, 'iPad, Safari');
  assert.equal(r.body.orbit, 'Starla');
  r = await call('PUT', 'skies/' + id, { data: sky('Gaffer', 3), base: 1 }, token);
  assert.equal(r.status, 200);
  assert.equal(r.body.rev, 2);
  r = await call('PUT', 'skies/' + id, { data: sky('Gaffer', 1), base: 1 }, token);
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 'stm_clash');
  assert.equal(r.body.sky.data.galaxies.length, 3);
  r = await call('GET', 'skies/' + id + '&meta=1', null, token);
  assert.equal(r.body.rev, 2);
  assert.equal(r.body.data, undefined);
  r = await call('GET', 'skies/' + id, null, token);
  assert.equal(r.body.data.galaxies.length, 3);
  assert.equal((await call('POST', 'skies', { title: 'x', data: { hello: 1 } }, token)).status, 400);
  assert.equal((await call('GET', 'skies/999', null, token)).status, 404);
});

test('a copy of the game on another site can call it', async () => {
  const r = await fetch(API + 'me', { method: 'OPTIONS', headers: { Origin: 'https://you.example', 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'x-starmatic-token,content-type' } });
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.match(r.headers.get('access-control-allow-headers'), /X-Starmatic-Token/);
});

test('the skies can\'t be read from the web, only through the pass', async () => {
  const data = readdirSync(dir).find(f => f.startsWith('starmatic-data-'));
  assert.match(data, /^starmatic-data-[0-9a-f]{16}$/, 'a folder with a name nobody can guess');
  const files = readdirSync(join(dir, data), { recursive: true }).map(String);
  assert.ok(files.includes('.htaccess'));
  for (const f of files.filter(f => f.endsWith('.php'))) {
    assert.ok(readFileSync(join(dir, data, f), 'utf8').startsWith('<?php http_response_code(404); exit; ?>'), f);
    const r = await fetch(`${SITE}/${data}/${f}`);
    assert.equal(r.status, 404, f);
    assert.doesNotMatch(await r.text(), /Gaffer/);
  }
  assert.ok(!readFileSync(join(dir, data, 'devices.php'), 'utf8').includes(token.split('.')[1]), 'only a hash of each pass is kept');
});

test('too many wrong passwords wait', async () => {
  let last;
  for (let i = 0; i < 11; i++) last = await call('POST', 'connect', { password: 'nope ' + i, device: 'x' });
  assert.equal(last.status, 429);
  assert.equal((await call('POST', 'connect', { password: PASSWORD, device: 'x' })).status, 429, 'even the right one, for a while');
  // (the test clears the tries so the page test can log in)
  const data = readdirSync(dir).find(f => f.startsWith('starmatic-data-'));
  rmSync(join(dir, data, 'tries.php'));
});

test('the page shows the skies and devices, downloads a sky, signs a device out, and deletes only after asking', async () => {
  let r = await form({ pass: PASSWORD });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  let page = await r.text();
  assert.match(page, /<b>Gaffer<\/b>/);
  assert.match(page, /iPad, Safari/);
  const n = /name="n" value="([0-9a-f]{32})"/.exec(page)[1];
  assert.equal((await (await form({ n: 'nope', get: id }, cookie)).text()).includes('"galaxies"'), false, 'no action without the page\'s own key');
  r = await form({ n, get: id }, cookie);
  assert.match(r.headers.get('content-disposition'), /Gaffer\.json/);
  assert.equal(JSON.parse(await r.text()).galaxies.length, 3);
  page = await (await form({ n, del: id }, cookie)).text();
  assert.match(page, /Delete “Gaffer”\?/);
  assert.equal((await call('GET', 'skies/' + id, null, token)).status, 200, 'asking first deletes nothing');
  const dev = /name="dev" value="([0-9a-f]{8})"/.exec(await (await form({ n, del: id, sure: 1 }, cookie)).text())[1];
  assert.equal((await call('GET', 'skies/' + id, null, token)).status, 404);
  await form({ n, dev }, cookie);
  assert.equal((await call('GET', 'me', null, token)).status, 401, 'the signed-out device can\'t save any more');
  assert.match(await (await fetch(FILE)).text(), /Type the password/, 'another browser has to type the password');
});
