import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStore, StudioError } from './store.mjs';
import { extract } from './generate.mjs';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root));
const readText = file => read(file).toString('utf8');
const owner = 'local-demo-owner';
const sessionLifetime = 20 * 60_000;

export function createStudioServer({ now = Date.now, verify } = {}) {
  const baseline = JSON.parse(readText('data/practice-published.json'));
  const store = createStore(baseline, {
    home: readText('index.html'), catalog: readText('praktika/index.html')
  }, verify ?? ((pages, { id, operation }) => {
    const catalog = extract(pages.catalog);
    if (operation === 'withdraw' && catalog.some(x => x.anchor === id)) throw Error('Card still present');
    const ids = [...pages.catalog.matchAll(/<article class="case-card" id="([^"]+)"/g)].map(x => x[1]);
    if (new Set(ids).size !== ids.length || ids.includes(id) !== (operation === 'publish')) throw Error('Card check failed');
  }));
  const sessions = new Map();
  let attempts = [];
  function createSession(response, mfa) {
    const token = randomBytes(32).toString('hex');
    sessions.set(token, { user: owner, mfa, expires: now() + sessionLifetime });
    response.setHeader('Set-Cookie', 'studio=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=1200');
  }
  const mime = { '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const reply = (status, type, content) => {
      res.writeHead(status, { 'Content-Type': type });
      res.end(content);
    };
    const json = (status, data) => reply(status, 'application/json; charset=utf-8', JSON.stringify(data));
    const html = value => reply(200, 'text/html; charset=utf-8', value);
    try {
      const origin = 'http://127.0.0.1:' + server.address().port;
      if (req.headers.host !== new URL(origin).host) throw new StudioError(403, 'Неверный адрес.');
      const path = new URL(req.url, origin).pathname;
      const method = req.method;
      const token = req.headers.cookie?.match(/(?:^|;\s*)studio=([a-f0-9]{64})(?:;|$)/)?.[1];
      const session = sessions.get(token);
      if (session?.expires <= now()) sessions.delete(token);
      const signedIn = session?.user === owner && session.expires > now();
      const allowed = signedIn && session.mfa === true;
      if (method !== 'GET' && (method !== 'POST' || req.headers.origin !== origin || req.headers['content-type'] !== 'application/json')) {
        throw new StudioError(403, 'Неверный источник запроса.');
      }
      if (method === 'GET') {
        const asset = path.match(/^\/(assets\/(?:fonts\/)?[\w.-]+\.(?:css|js|svg|woff2|png|jpg|webp))$/);
        if (asset) return reply(200, mime[path.slice(path.lastIndexOf('.'))], read(asset[1]));
        if (path === '/public-preview/practice') return html(store.pages().catalog.replace('<head>', '<head><base href="/praktika/">'));
        if (path === '/public-preview/home') return html(store.pages().home.replace('<head>', '<head><base href="/">'));
        if (path === '/') {
          res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
          if (allowed) return html(read('studio/editor.html'));
          return html(readText('studio/login.html').replace('%%STEP%%', signedIn ? 'mfa' : 'login').replace('%%LABEL%%', signedIn ? 'Имитировать второй фактор' : 'Войти в тестовый кабинет'));
        }
        if (path === '/studio/login.mjs' || path === '/studio/studio.css' ||
          (allowed && ['/studio/editor.mjs', '/studio/card.mjs'].includes(path))) {
          return reply(200, mime[path.slice(path.lastIndexOf('.'))], read(path.slice(1)));
        }
      }
      if (method === 'POST' && path === '/api/login') {
        attempts = attempts.filter(time => now() - time < 60_000);
        if (attempts.length >= 8) throw new StudioError(429, 'Повторите вход через минуту.');
        attempts.push(now());
        sessions.delete(token);
        createSession(res, false);
        return json(200, {});
      }
      if (method === 'POST' && path === '/api/mfa' && signedIn) {
        sessions.delete(token);
        createSession(res, true);
        return json(200, {});
      }
      if (method === 'POST' && path === '/api/logout') {
        sessions.delete(token);
        res.setHeader('Set-Cookie', 'studio=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
        return json(200, {});
      }
      if (!path.startsWith('/api/')) throw new StudioError(404, 'Страница не найдена.');
      if (!signedIn) throw new StudioError(401, 'Войдите снова.');
      if (!allowed) throw new StudioError(403, 'Требуется второй фактор.');
      if (method === 'GET' && path === '/api/cases') return json(200, store.list());
      if (method !== 'POST') throw new StudioError(404, 'Операция не найдена.');
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 180_000) throw new StudioError(413, 'Слишком большой запрос.');
      }
      const body = JSON.parse(raw);
      if (path === '/api/save') return json(200, store.save(body.id, body.version, body.data));
      if (path === '/api/publish' || path === '/api/withdraw') {
        return json(200, store.publish(body.id, body.version, path.slice(5), body.key, body.confirmedVersion));
      }
      if (path === '/api/discard') {
        store.discard(body.id, body.version);
        return json(200, {});
      }
      throw new StudioError(404, 'Операция не найдена.');
    } catch (error) {
      if (error instanceof StudioError) return json(error.status, { message: error.message });
      if (error.code === 'ENOENT') return json(404, { message: 'Файл не найден.' });
      return json(400, { message: 'Не удалось обработать запрос. Проверьте поля и повторите.' });
    }
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.STUDIO_PORT ?? 8766);
  createStudioServer().listen(port, '127.0.0.1', () => console.log('Локальный деморежим: http://127.0.0.1:' + port));
}
