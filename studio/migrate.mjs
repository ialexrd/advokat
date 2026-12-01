import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extract, mark, renderPage } from './generate.mjs';
const read = file => readFileSync(file, 'utf8');
const practice = read('praktika/index.html');
const home = read('index.html');
const rows = extract(practice);
const featured = extract(home);
if (rows.length !== 12 || featured.length !== 3 || new Set(rows.map(x => x.anchor)).size !== 12) throw Error('Unexpected migration inventory');
const homeOrder = featured.map(x => {
  const row = rows.find(row => JSON.stringify(row.data) === JSON.stringify(x.data));
  if (!row) throw Error('Homepage case does not match the catalog: ' + x.data.title);
  return row.anchor;
});
const data = { homeOrder, cases: rows.map(({ anchor, data }) => ({ anchor, data })) };
for (const [file, html, marker, found, entries, anchored] of [
  ['index.html', home, 'home', featured, homeOrder.map(a => rows.find(x => x.anchor === a)), false],
  ['praktika/index.html', practice, 'catalog', rows, rows, true]
]) {
  const marked = mark(html, marker, found);
  const generated = renderPage(marked, marker, entries, anchored);
  if (extract(generated).some((item, index) => item.original !== found[index].original)) throw Error('Markup changed: ' + file);
  writeFileSync(file, marked);
}
mkdirSync('data', { recursive: true });
writeFileSync('data/practice-published.json', JSON.stringify(data, null, 2) + '\n');
