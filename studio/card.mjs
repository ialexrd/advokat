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
