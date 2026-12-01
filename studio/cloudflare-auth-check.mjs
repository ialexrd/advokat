import { listPublishedCases, publishCase, withdrawCase } from './cloudflare-publish.mjs';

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
