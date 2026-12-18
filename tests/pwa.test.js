import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const currentCache = source.match(/const CACHE = '([^']+)'/)[1];
function worker(fetch = async () => { throw new Error('Offline'); }) {
  const listeners = {};
  const deleted = [];
  let skipped = false;
  runInNewContext(source, {
    URL, AbortSignal, Response, fetch,
    self: {
      registration: {scope: 'https://example.com/movie-quest/'},
      location: {origin: 'https://example.com'},
      addEventListener: (name, callback) => { listeners[name] = callback; },
      skipWaiting: () => { skipped = true; },
      clients: {claim: async () => {}},
    },
    caches: {
      match: async () => new Response('Offline screen'),
      keys: async () => ['other-app-cache', 'moviequest-shell-old', currentCache],
      delete: async key => { deleted.push(key); },
    },
  });
  return {listeners, deleted, skipped: () => skipped};
}

test('PWA never intercepts APIs, authentication or sibling applications', () => {
  const {listeners} = worker();
  for (const [url, method] of [
    ['https://api.example.com/movie/1', 'GET'],
    ['https://example.com/another-app/', 'GET'],
    ['https://example.com/movie-quest/api/user', 'GET'],
    ['https://example.com/movie-quest/', 'POST'],
    ['https://www.gstatic.com/firebasejs/auth.js', 'GET'],
  ]) {
    listeners.fetch({request: {url, method}, respondWith: () => assert.fail(`Intercepted ${url}`)});
  }
});
test('Offline navigation uses a clear fallback instead of a broken authenticated shell', async () => {
  let response;
  worker().listeners.fetch({request: {url: 'https://example.com/movie-quest/', method: 'GET', mode: 'navigate'}, respondWith: value => { response = value; }});
  assert.equal(await (await response).text(), 'Offline screen');
});
test('Online navigation fetches the latest document', async () => {
  let response;
  worker(async () => new Response('Latest version')).listeners.fetch({request: {url: 'https://example.com/movie-quest/', method: 'GET', mode: 'navigate'}, respondWith: value => { response = value; }});
  assert.equal(await (await response).text(), 'Latest version');
});
test('Activation preserves other apps caches and waits for explicit update acceptance', async () => {
  const instance = worker();
  let activation;
  instance.listeners.activate({waitUntil: promise => { activation = promise; }});
  await activation;
  assert.deepEqual(instance.deleted, ['moviequest-shell-old']);
  assert.equal(instance.skipped(), false);
  instance.listeners.message({data: {type: 'SKIP_WAITING'}});
  assert.equal(instance.skipped(), true);
});
test('Manifest paths and install icons resolve within the project subdirectory', async () => {
  const manifest = JSON.parse(await readFile(new URL('../manifest.webmanifest', import.meta.url)));
  const base = 'https://example.com/movie-quest/';
  assert.equal(new URL(manifest.scope, base).href, base);
  assert.equal(new URL(manifest.start_url, base).href, base + '#/explore');
  for (const icon of manifest.icons) {
    assert.ok(new URL(icon.src, base).href.startsWith(base));
    const bytes = await readFile(new URL('../' + icon.src, import.meta.url));
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  }
});
