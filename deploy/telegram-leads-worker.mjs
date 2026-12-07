const origins = new Set(['https://advokatvia.ru', 'https://www.advokatvia.ru', 'https://advokatvia.ru.swtest.ru', 'http://advokatvia.ru.swtest.ru']);

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!origins.has(origin)) return Response.json({ ok: false }, { status: 403 });
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
      Vary: 'Origin'
    };
    const reply = (ok, status) => Response.json({ ok }, { status, headers });
    if (new URL(request.url).pathname !== '/lead') return reply(false, 404);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(false, 405);
    if (!env.TG_BOT_TOKEN || !env.TG_CHAT_ID || !env.LEAD_RATE_LIMITER) return reply(false, 503);
    const ip = request.headers.get('CF-Connecting-IP');
    if (!ip || !(await env.LEAD_RATE_LIMITER.limit({ key: ip })).success) return reply(false, 429);

    let input;
    try {
      const body = await request.text();
      if (body.length > 4096) return reply(false, 413);
      input = JSON.parse(body);
    } catch { return reply(false, 400); }

    if (input?.consent !== true || typeof input.name !== 'string' ||
        typeof input.phone !== 'string' || typeof input.question !== 'string') return reply(false, 400);
    const name = input.name.trim();
    const phone = input.phone.trim();
    const question = input.question.trim();
    const digits = phone.replace(/\D/g, '');
    if (!name || name.length > 80 || phone.length > 30 || !/^\+?[0-9 ()-]+$/.test(phone) ||
        digits.length < 7 || digits.length > 15 || question.length > 400) return reply(false, 400);

    const message = ['Новая заявка с сайта ADVokatvia', 'Имя: ' + name, 'Телефон: ' + phone];
    if (question) message.push('Вопрос: ' + question);
    try {
      const response = await fetch('https://api.telegram.org/bot' + env.TG_BOT_TOKEN + '/sendMessage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: env.TG_CHAT_ID, text: message.join('\n'), link_preview_options: { is_disabled: true } }),
        signal: AbortSignal.timeout(8000)
      });
      return response.ok && (await response.json()).ok === true ? reply(true, 200) : reply(false, 502);
    } catch { return reply(false, 502); }
  }
};
