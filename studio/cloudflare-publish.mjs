import { validate } from './card.mjs';
import { extract, mark, renderPage } from './generate.mjs';

const repo = 'https://api.github.com/repos/ialexrd/advokat';
const branch = 'gh-pages';
const catalog = 'praktika/index.html';
const dataFile = 'data/practice-published.json';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export async function publishCase(env, input, request = fetch) {
  return updateCase(env, input, 'publish', request);
}

export async function withdrawCase(env, input, request = fetch) {
  return updateCase(env, input, 'withdraw', request);
}

async function updateCase(env, input, action, request) {
  if (input?.confirmed !== true || !uuid.test(input?.id ?? '')) throw Error('invalid-input');
  const data = action === 'publish' ? validate(input.data, true) : null;
  const anchor = 'delo-' + input.id;
  const { api, head, state, template } = await readCatalog(env, request);
  const existing = state.cases.find(row => row.anchor === anchor);
  if (action === 'publish' && existing && JSON.stringify(existing.data) !== JSON.stringify(data)) throw Error('case-conflict');
  if ((action === 'publish' && existing) || (action === 'withdraw' && !existing)) {
    return { state: 'unchanged', anchor, commit: head };
  }
  const cases = action === 'publish'
    ? [{ anchor, data }, ...state.cases]
    : state.cases.filter(row => row.anchor !== anchor);
  const next = { ...state, cases };
  const generated = renderPage(template, 'catalog', next.cases, true);
  if (env.PUBLISH_ENABLED !== 'true') return { state: 'dry-run', anchor };
  const commit = await api('/git/commits/' + head);
  const tree = await api('/git/trees', 'POST', { base_tree: commit.tree.sha, tree: [
    { path: catalog, mode: '100644', type: 'blob', content: generated },
    { path: dataFile, mode: '100644', type: 'blob', content: JSON.stringify(next, null, 2) + '\n' }
  ] });
  const nextCommit = await api('/git/commits', 'POST', {
    message: action === 'publish' ? 'Добавить дело в судебную практику' : 'Снять дело с публикации',
    tree: tree.sha, parents: [head]
  });
  await api('/git/refs/heads/' + branch, 'PATCH', { sha: nextCommit.sha, force: false });
  return { state: 'submitted', anchor, commit: nextCommit.sha };
}

export async function listPublishedCases(env, request = fetch) {
  const { state } = await readCatalog(env, request);
  return state.cases.flatMap(({ anchor, data }) => {
    const id = anchor.slice('delo-'.length);
    return anchor.startsWith('delo-') && uuid.test(id)
      ? [{ id, title: data.title, category: data.category }]
      : [];
  });
}

async function readCatalog(env, request) {
  if (!env.GITHUB_TOKEN) throw Error('github-unconfigured');
  const api = async (endpoint, method = 'GET', body) => {
    const response = await request(repo + endpoint, {
      method, headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, Accept: 'application/vnd.github+json',
        'User-Agent': 'ADVokatvia-Studio', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) throw Error('github-' + response.status);
    return response.json();
  };
  const ref = await api('/git/ref/heads/' + branch);
  const head = ref.object.sha;
  const read = async file => {
    const result = await api('/contents/' + file + '?ref=' + head);
    if (result.encoding !== 'base64') throw Error('unexpected-file');
    return new TextDecoder().decode(Uint8Array.from(atob(result.content.replace(/\s/g, '')), c => c.charCodeAt(0)));
  };
  const html = await read(catalog);
  const marker = '<!-- practice:catalog:start -->';
  let state;
  let template = html;
  if (html.includes(marker)) {
    state = JSON.parse(await read(dataFile));
  } else {
    const rows = extract(html);
    if (!rows.length || rows.length !== (html.match(/<article class="case-card" id="delo-/g) ?? []).length) throw Error('catalog-shape');
    state = { homeOrder: [], cases: rows.map(({ anchor, data }) => ({ anchor, data })) };
    template = mark(html, 'catalog', rows);
  }
  return { api, head, state, template };
}
