import { card, fields } from './card.mjs';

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
