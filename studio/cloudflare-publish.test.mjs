import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { publishCase } from './cloudflare-publish.mjs';

const original = execFileSync('git', ['show', '77d1c75:praktika/index.html'], { encoding: 'utf8' });
const input = { id: '00000000-0000-4000-8000-000000000001', confirmed: true, data: {
  category: 'Гражданские дела', title: 'Вымышленный тест', summary: '<script>text</script>',
  circumstances: 'Абзац один\nАбзац два', result: 'Вымышленный результат.'
} };

function github() {
  let html = original;
  let data;
  let head = 'original';
  let tree;
  const writes = [];
  return { writes, request(url, options) {
    const path = new URL(url).pathname.split('/repos/ialexrd/advokat')[1];
    if (options.method !== 'GET') writes.push([path, JSON.parse(options.body)]);
    if (path === '/git/ref/heads/gh-pages') return Response.json({ object: { sha: head } });
    if (path.startsWith('/git/commits/') && options.method === 'GET') return Response.json({ tree: { sha: 'oldtree' } });
    if (path.startsWith('/contents/')) {
      return Response.json({ encoding: 'base64', content: Buffer.from(path.endsWith('.html') ? html : data).toString('base64') });
    }
    if (path === '/git/trees') { tree = writes.at(-1)[1].tree; return Response.json({ sha: 'newtree' }); }
    if (path === '/git/commits') return Response.json({ sha: 'newcommit' });
    if (path === '/git/refs/heads/gh-pages') {
      html = tree[0].content;
      data = tree[1].content;
      head = 'newcommit';
      return Response.json({});
    }
    throw Error(path);
  } };
}

test('dry run reads and renders production template without writing', async () => {
  const mock = github();
  const result = await publishCase({ GITHUB_TOKEN: 'fixture' }, input, mock.request);
  assert.equal(result.state, 'dry-run');
  assert.deepEqual(mock.writes, []);
});

test('publication adapter uses one non-force ref update and repeats without duplication', async () => {
  const mock = github();
  const env = { GITHUB_TOKEN: 'fixture', PUBLISH_ENABLED: 'true' };
  const first = await publishCase(env, input, mock.request);
  assert.equal(first.state, 'submitted');
  assert.equal(mock.writes.length, 3);
  assert.equal(mock.writes.at(-1)[1].force, false);
  const html = mock.writes[0][1].tree[0].content;
  assert.match(html, /&lt;script&gt;text&lt;\/script&gt;/);
  assert.equal(html.split('id="' + first.anchor + '"').length, 2);
  assert.deepEqual(await publishCase(env, input, mock.request), first);
  assert.equal(mock.writes.length, 3);
});
