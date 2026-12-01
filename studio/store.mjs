import { randomUUID } from 'node:crypto';
import { validate } from './card.mjs';
import { renderPage } from './generate.mjs';

export class StudioError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function createStore(baseline, templates, verify = () => {}) {
  const rows = new Map(baseline.cases.map(({ anchor, data }) => [anchor, {
    anchor, draft: data, published: data, version: 1, updatedAt: null, status: 'published'
  }]));
  const jobs = new Map();
  const audit = [];
  let pages = { ...templates };
  const record = (action, anchor, version) => audit.push({ action, anchor, version, at: new Date().toISOString() });
  const find = id => {
    if (!rows.has(id)) throw new StudioError(404, 'Дело не найдено.');
    return rows.get(id);
  };
  const versionOf = (row, version) => {
    if (row.version !== version) throw new StudioError(409, 'Дело изменилось. Обновите список.');
  };
  function save(id, version, data) {
    const draft = validate(data);
    const row = id ? find(id) : { anchor: 'delo-' + randomUUID(), version: 0, published: null, status: 'draft' };
    versionOf(row, version);
    const next = { ...row, draft, version: row.version + 1, updatedAt: new Date().toISOString() };
    rows.set(next.anchor, next);
    record('save', next.anchor, next.version);
    return next;
  }
  function publish(id, version, operation, key, confirmedVersion) {
    if (!/^[\w-]{16,80}$/.test(key ?? '')) throw new StudioError(400, 'Не указан идентификатор операции.');
    const signature = JSON.stringify([id, version, operation, confirmedVersion]);
    if (jobs.has(key)) {
      const previous = jobs.get(key);
      if (previous.signature !== signature) throw new StudioError(409, 'Этот идентификатор уже использован.');
      return previous.result;
    }
    const row = find(id);
    versionOf(row, version);
    if (operation === 'publish' && confirmedVersion !== version) throw new StudioError(400, 'Подтвердите проверку этой версии.');
    if (operation === 'withdraw' && !row.published) throw new StudioError(409, 'На сайте нет опубликованной версии.');
    const published = operation === 'publish' ? validate(row.draft, true) : null;
    const next = { ...row, published, version: row.version + 1,
      updatedAt: new Date().toISOString(), status: published ? 'published' : 'withdrawn' };
    const candidates = new Map(rows);
    candidates.set(id, next);
    const legacy = new Set(baseline.cases.map(x => x.anchor));
    const newCases = [...candidates.values()].filter(x => !legacy.has(x.anchor)).reverse();
    const cases = [...newCases, ...baseline.cases.map(x => candidates.get(x.anchor))].filter(x => x.published);
    const entries = cases.map(x => ({ anchor: x.anchor, data: x.published }));
    const featured = baseline.homeOrder.map(anchor => entries.find(x => x.anchor === anchor)).filter(Boolean);
    const generated = {
      catalog: renderPage(templates.catalog, 'catalog', entries, true),
      home: renderPage(templates.home, 'home', featured, false)
    };
    try { verify(generated, { id, operation, version }); }
    catch { record('error', id, version); throw new StudioError(503, 'Локальная проверка публикации не прошла. Черновик сохранён.'); }
    pages = generated;
    rows.set(id, next);
    record(operation, id, next.version);
    jobs.set(key, { signature, result: next });
    return next;
  }
  function discard(id, version) {
    const row = find(id);
    versionOf(row, version);
    if (row.status !== 'draft' || row.published) throw new StudioError(409, 'Удалить можно только неопубликованный черновик.');
    rows.delete(id);
    record('discard', id, version);
  }
  return { list: () => [...rows.values()], save, publish, discard, pages: () => ({ ...pages }), audit: () => [...audit] };
}
