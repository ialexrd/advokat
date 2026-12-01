import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStudioServer } from './server.mjs';
import { card, validate } from './card.mjs';
import { extract, renderPage } from './generate.mjs';
import { createStore } from './store.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const baseline = JSON.parse(read('data/practice-published.json'));
const templates = { home: read('index.html'), catalog: read('praktika/index.html') };
const sample = { category: 'Гражданские дела', title: 'Вымышленный пример', summary: '<img onerror="x"> &', circumstances: 'Первый\nВторой', result: '<script>bad()</script>' };

test('generator preserves 12 catalog cards, the 3 homepage cards and their exact HTML', () => {
  for (const [marker, html, rows, anchored] of [
    ['catalog', templates.catalog, baseline.cases, true],
    ['home', templates.home, baseline.homeOrder.map(a => baseline.cases.find(x => x.anchor === a)), false]
  ]) {
    const old = extract(html);
    assert.equal(old.length, anchored ? 12 : 3);
    const regenerated = extract(renderPage(html, marker, rows, anchored));
    assert.deepEqual(regenerated.map(x => x.original), old.map(x => x.original));
  }
});

test('plain text escaping, paragraph breaks, and five-field validation', () => {
  const html = card(sample, { anchor: 'delo-1' });
  assert.match(html, /&lt;img onerror=&quot;x&quot;&gt; &amp;/);
  assert.match(html, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.match(html, /<p>Первый<\/p><p>Второй<\/p>/);
  assert.throws(() => card(sample, { anchor: 'delo-1"onerror' }));
  assert.throws(() => validate({ ...sample, extra: 'extra' }));
  assert.throws(() => validate({ ...sample, title: ' ' }, true));
  assert.equal(validate({ ...sample, title: '' }).title, '');
});

test('working and published revisions, failed deployment, retries, conflicts and withdrawal', () => {
  let broken = true;
  const store = createStore(baseline, templates, () => { if (broken) throw Error(); });
  const old = store.list()[0];
  const draft = store.save(old.anchor, old.version, sample);
  assert.equal(draft.published.title, old.published.title);
  assert.throws(() => store.save(old.anchor, old.version, sample), { status: 409 });
  const args = [draft.anchor, draft.version, 'publish', 'publish-123456789', draft.version];
  assert.throws(() => store.publish(...args), { status: 503 });
  assert.deepEqual(store.pages(), templates);
  assert.deepEqual(store.list()[0], draft);
  broken = false;
  const published = store.publish(...args);
  assert.deepEqual(store.publish(...args), published);
  assert.throws(() => store.publish(...args.slice(0, 4), 999), { status: 409 });
  assert.match(store.pages().catalog, /Вымышленный пример/);
  assert.match(store.pages().home, /Вымышленный пример/);
  store.publish(draft.anchor, published.version, 'withdraw', 'withdraw-123456789');
  assert(!store.pages().catalog.includes('id="' + draft.anchor + '"'));
  assert(!store.pages().home.includes('Вымышленный пример'));
  assert.equal(store.list().find(x => x.anchor === draft.anchor).draft.title, sample.title);
});

test('test API denies anonymous, fake, pre-MFA, revoked and expired sessions; rejects cross-origin writes', async t => {
  let time = Date.now();
  const server = createStudioServer({ now: () => time });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const get = (path, cookie) => fetch(origin + path, { headers: cookie ? { cookie } : {} });
  const post = (path, cookie, requestOrigin = origin, data = {}) => fetch(origin + path, {
    method: 'POST', headers: { origin: requestOrigin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(data)
  });
  const cookie = response => response.headers.get('set-cookie').split(';')[0];
  assert.equal((await get('/api/cases')).status, 401);
  assert.equal((await get('/api/cases', 'studio=' + 'a'.repeat(64))).status, 401);
  assert.equal((await get('/studio/editor.html')).status, 404);
  const first = cookie(await post('/api/login'));
  assert.equal((await get('/api/cases', first)).status, 403);
  assert.equal((await post('/api/save', first)).status, 403);
  const second = cookie(await post('/api/mfa', first));
  assert.equal((await get('/api/cases', first)).status, 401);
  assert.equal((await post('/api/save', second, 'https://example.test')).status, 403);
  const saved = await post('/api/save', second, origin, { id: null, version: 0, data: sample });
  assert.equal(saved.status, 200);
  assert(!(await (await get('/public-preview/practice')).text()).includes(sample.title));
  assert.equal((await post('/api/logout', second)).status, 200);
  assert.equal((await get('/api/cases', second)).status, 401);
  const third = cookie(await post('/api/mfa', cookie(await post('/api/login'))));
  time += 21 * 60_000;
  assert.equal((await get('/api/cases', third)).status, 401);
});
