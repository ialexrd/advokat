// Generated from the Studio modules; paste into Cloudflare Edit code.
export const fields = ['category', 'title', 'summary', 'circumstances', 'result'];
export const categories = ['Гражданские дела', 'Уголовные дела', 'Арбитражные споры', 'Административные дела', 'Административные правонарушения'];
export const limits = { category: 100, title: 180, summary: 800, circumstances: 12000, result: 12000 };

export function validate(data, complete = false) {
  if (!data || Object.keys(data).length !== fields.length) throw Error('Требуются пять полей.');
  return Object.fromEntries(fields.map(key => {
    let value = data[key];
    if (typeof value !== 'string' || value.length > limits[key]) throw Error('Некорректное поле: ' + key);
    if (complete) value = value.trim();
    if (complete && !value) throw Error('Заполните все пять полей.');
    if (key === 'category' && value && !categories.includes(value)) throw Error('Выберите категорию.');
    return [key, value];
  }));
}

const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escape = value => String(value).replace(/[&<>"']/g, char => escapes[char]);
const paragraphs = value => String(value).split(/\r?\n+/).map(line => '<p>' + escape(line) + '</p>').join('');

export function card(data, { anchor, open = false } = {}) {
  if (anchor && !/^delo-(?:\d+|[0-9a-f-]{36})$/.test(anchor)) throw Error('Некорректный якорь.');
  return '<article class="case-card"' + (anchor ? ' id="' + anchor + '"' : '') + ' data-reveal="up"><small>'
    + escape(data.category) + '</small><h3>' + escape(data.title) + '</h3><p>' + escape(data.summary)
    + '</p><details' + (open ? ' open' : '') + '><summary>Подробнее о деле</summary><h4>Обстоятельства</h4>'
    + paragraphs(data.circumstances) + '<h4>Результат</h4>' + paragraphs(data.result) + '</details></article>';
}


const pattern = /<article class="case-card"(?: id="(delo-[^"]+)")? data-reveal="up"><small>(.*?)<\/small><h3>(.*?)<\/h3><p>(.*?)<\/p><details><summary>Подробнее о деле<\/summary><h4>Обстоятельства<\/h4><p>(.*?)<\/p><h4>Результат<\/h4><p>(.*?)<\/p><\/details><\/article>/gs;
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: '\u00a0' };

export function extract(html) {
  return [...html.matchAll(pattern)].map(([original, anchor, ...values]) => {
    const data = Object.fromEntries(fields.map((key, index) => {
      if (/<[^>]*>/.test(values[index])) throw Error('Для этой карточки нужна ручная миграция: ' + anchor);
      return [key, values[index].replace(/&([\w#]+);/g, (entity, name) => entities[name] ?? entity)];
    }));
    return { original, anchor, data };
  });
}

export function renderPage(html, marker, rows, anchored) {
  const start = '<!-- practice:' + marker + ':start -->';
  const end = '<!-- practice:' + marker + ':end -->';
  const parts = html.split(start);
  if (parts.length !== 2 || parts[1].split(end).length !== 2) throw Error('Неверные границы списка: ' + marker);
  const suffix = parts[1].split(end)[1];
  return parts[0] + start + '\n' + rows.map(row => card(row.data, { anchor: anchored ? row.anchor : undefined })).join('\n') + '\n' + end + suffix;
}

export function mark(html, marker, rows) {
  if (!rows.length) throw Error('Не найдены карточки.');
  const start = html.indexOf(rows[0].original);
  const last = rows.at(-1).original;
  const end = html.indexOf(last, start) + last.length;
  const actual = html.slice(start, end).replace(pattern, '').trim();
  if (start < 0 || actual) throw Error('Список не является непрерывным: ' + marker);
  return html.slice(0, start) + '<!-- practice:' + marker + ':start -->\n' + html.slice(start, end)
    + '\n<!-- practice:' + marker + ':end -->' + html.slice(end);
}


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


const project = 'advokatvia';
const keyUrl = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const origins = new Set(['http://localhost:8767', 'https://ialexrd.github.io']);
const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

function decode(segment) {
  if (!/^[\w-]+$/.test(segment)) throw Error('Invalid JWT segment');
  return Uint8Array.from(atob(segment.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
}

export async function verifyFirebase(token, getKeys, now = Math.floor(Date.now() / 1000)) {
  if (!token || token.length > 8192) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const [headerPart, claimsPart, signature] = parts;
    const decoder = new TextDecoder();
    const header = JSON.parse(decoder.decode(decode(headerPart)));
    const claims = JSON.parse(decoder.decode(decode(claimsPart)));
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid ||
        claims.aud !== project || claims.iss !== 'https://securetoken.google.com/' + project ||
        typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128 ||
        ![claims.exp, claims.iat, claims.auth_time].every(Number.isInteger) ||
        claims.exp <= now || claims.iat > now || claims.auth_time > now ||
        claims.email_verified !== true || claims.firebase?.sign_in_provider !== 'google.com') return null;
    const jwk = (await getKeys()).find(key => key.kid === header.kid && key.kty === 'RSA');
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
    const valid = await crypto.subtle.verify(algorithm, key, decode(signature),
      new TextEncoder().encode(headerPart + '.' + claimsPart));
    return valid ? claims.sub : null;
  } catch { return null; }
}

async function getKeys() {
  const response = await fetch(keyUrl);
  if (!response.ok) throw Error('Firebase public keys unavailable');
  return (await response.json()).keys;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json', 'Vary': 'Origin' };
    if (origins.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
    const json = (body, status) => Response.json(body, { status, headers });
    if (url.pathname === '/health' && request.method === 'GET') return json({ status: 'ok', mode: 'auth-check' }, 200);
    if (!['/verify', '/publish', '/cases', '/withdraw'].includes(url.pathname)) return json({ ok: false }, 404);
    if (!origins.has(origin)) return json({ ok: false }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      ...headers, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type'
    } });
    if (request.method !== 'POST') return json({ ok: false }, 405);
    if (!env.ALLOWED_FIREBASE_UID) return json({ ok: false }, 503);
    const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
    const uid = await verifyFirebase(token, getKeys);
    if (!uid) return json({ ok: false }, 401);
    if (uid !== env.ALLOWED_FIREBASE_UID) return json({ ok: false }, 403);
    if (url.pathname === '/verify') return json({ ok: true }, 200);
    try {
      if (url.pathname === '/cases') return json({ ok: true, cases: await listPublishedCases(env) }, 200);
      const body = await request.text();
      if (body.length > 100_000) return json({ ok: false }, 413);
      const input = JSON.parse(body);
      const withdrawing = url.pathname === '/withdraw';
      const live = withdrawing || input?.mode === 'live';
      if (live && env.PUBLISH_ENABLED !== 'true') {
        return json({ ok: false, code: 'live-publication-not-enabled' }, 403);
      }
      const update = withdrawing ? withdrawCase : publishCase;
      return json({ ok: true, ...(await update({
        GITHUB_TOKEN: env.GITHUB_TOKEN,
        PUBLISH_ENABLED: live ? 'true' : 'false'
      }, input)) }, 200);
    } catch (error) {
      const code = error.message;
      if (code === 'github-unconfigured') return json({ ok: false, code }, 503);
      if (/^(github-\d+|catalog-shape|unexpected-file|case-conflict)$/.test(code)) return json({ ok: false, code }, 502);
      return json({ ok: false, code: 'invalid-input' }, 400);
    }
  }
};
