import { card, categories, fields } from './card.mjs';

const byId = id => document.getElementById(id);
const form = byId('editor');
const privacy = byId('privacy');
const preview = byId('preview');
const labels = { published: 'Опубликовано локально', draft: 'Черновик', withdrawn: 'Снято локально' };
const placeholders = { category: 'Категория дела', title: 'Название дела', summary: 'Краткое описание',
  circumstances: 'Здесь появятся обстоятельства дела.', result: 'Здесь появится результат.' };
let rows = [];
let current = null;
let dirty = false;
let busy = false;
let pending = null;

for (const category of categories) form.elements.category.add(new Option(category, category));

async function api(action, body) {
  const response = await fetch('/api/' + action, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  if ([401, 403].includes(response.status)) location.replace('/');
  const data = await response.json();
  if (!response.ok) throw Error(data.message);
  return data;
}

function button(text, handler, variant = 'tertiary') {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  element.className = 'ui-button ui-button--' + variant + ' ui-button--compact';
  element.addEventListener('click', handler);
  return element;
}

function list() {
  const query = byId('search').value.toLocaleLowerCase('ru').trim();
  const filter = byId('filter').value;
  const output = byId('cases');
  output.replaceChildren();
  for (const row of rows.filter(x => (!filter || x.status === filter) &&
    (x.draft.title + ' ' + x.draft.category).toLocaleLowerCase('ru').includes(query))) {
    const item = document.createElement('li');
    const meta = document.createElement('small');
    meta.textContent = [row.draft.category, labels[row.status],
      row.updatedAt && new Date(row.updatedAt).toLocaleString('ru')].filter(Boolean).join(' · ');
    const title = document.createElement('h2');
    title.textContent = row.draft.title || 'Без названия';
    const description = document.createElement('p');
    description.textContent = row.draft.summary;
    const actions = document.createElement('div');
    actions.className = 'studio-controls';
    actions.append(button('Редактировать', () => open(row), 'secondary'),
      button('Предпросмотр', () => { open(row); byId('content').scrollIntoView(); preview.querySelector('summary').focus(); }));
    if (row.published) actions.append(button('Снять с публикации', () => mutateRow(row, 'withdraw')));
    if (row.status === 'draft') actions.append(button('Удалить черновик', () => mutateRow(row, 'discard')));
    item.append(meta, title, description, actions);
    output.append(item);
  }
  if (!output.children.length) {
    const empty = document.createElement('li');
    empty.textContent = 'Дела не найдены.';
    output.append(empty);
  }
}

const formData = () => Object.fromEntries(fields.map(key => [key, form.elements[key].value]));
function renderPreview() {
  const data = formData();
  for (const key of fields) if (!data[key].trim()) data[key] = placeholders[key];
  const open = preview.querySelector('details')?.open;
  const template = document.createElement('template');
  template.innerHTML = card(data, { open });
  preview.replaceChildren(template.content);
}
function open(row = null) {
  if (busy) return;
  current = row;
  dirty = false;
  pending = null;
  form.reset();
  for (const key of fields) form.elements[key].value = row?.draft[key] ?? '';
  byId('editor-title').textContent = row ? 'Редактировать дело' : 'Новое дело';
  byId('list-view').hidden = true;
  byId('edit-view').hidden = false;
  preview.replaceChildren();
  renderPreview();
  form.elements.category.focus();
}

async function refresh() {
  rows = await api('cases');
  list();
}
async function run(action) {
  if (busy) return;
  busy = true;
  try { await action(); }
  catch (error) { byId('status').textContent = error.message; }
  finally { busy = false; }
}
async function save() {
  current = await api('save', { id: current?.anchor ?? null, version: current?.version ?? 0, data: formData() });
  dirty = false;
  pending = null;
  byId('editor-title').textContent = 'Редактировать дело';
}
async function mutateRow(row, action) {
  if (!confirm(action === 'withdraw' ? 'Снять дело в локальном превью?' : 'Удалить сохранённый черновик?')) return;
  await run(async () => {
    await api(action, { id: row.anchor, version: row.version, key: crypto.randomUUID() });
    await refresh();
    byId('status').textContent = action === 'withdraw' ? 'Дело снято в локальном превью.' : 'Черновик удалён.';
  });
}
byId('new').onclick = () => open();
byId('refresh').onclick = () => run(refresh);
byId('filter').onchange = list;
byId('search').oninput = list;
form.oninput = event => {
  if (event.target === privacy) return;
  privacy.checked = false;
  pending = null;
  dirty = true;
  renderPreview();
};
form.onsubmit = event => {
  event.preventDefault();
  run(async () => { await save(); byId('status').textContent = 'Черновик сохранён.'; });
};
byId('publish').onclick = () => run(async () => {
  if (!privacy.checked) throw Error('Подтвердите проверку текста.');
  if (!confirm('Показать эту версию в локальном публичном превью?')) return;
  if (dirty || !current) await save();
  pending ??= { id: current.anchor, version: current.version, key: crypto.randomUUID(), confirmedVersion: current.version };
  current = await api('publish', pending);
  pending = null;
  privacy.checked = false;
  byId('status').textContent = 'Дело опубликовано локально. Рабочий сайт не менялся.';
});
byId('cancel').onclick = () => {
  if (busy || (dirty && !confirm('Закрыть редактор без сохранения?'))) return;
  dirty = false;
  byId('edit-view').hidden = true;
  byId('list-view').hidden = false;
  byId('new').focus();
  run(refresh);
};
byId('logout').onclick = () => {
  if (dirty && !confirm('Выйти без сохранения?')) return;
  run(async () => { await api('logout', {}); dirty = false; location.replace('/'); });
};
window.addEventListener('beforeunload', event => { if (dirty) event.preventDefault(); });
run(refresh);
