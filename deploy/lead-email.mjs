import { connect } from 'cloudflare:sockets';

const sender = 'zayavki@advokatvia.ru';
const recipient = 'vorlo17@mail.ru';
const encode = value => btoa(String.fromCharCode(...new TextEncoder().encode(value)));

export async function sendLeadEmail(password, text) {
  const socket = connect({ hostname: 'smtp.spaceweb.ru', port: 465 }, { secureTransport: 'on' });
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  let timer;

  async function expect(codes) {
    for (let count = 0; count < 50; count++) {
      while (!buffer.includes('\r\n')) {
        const { value, done } = await reader.read();
        if (done || buffer.length > 8192) throw Error('SMTP response unavailable');
        buffer += decoder.decode(value, { stream: true });
      }
      const end = buffer.indexOf('\r\n');
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const match = /^(\d{3})([ -])/.exec(line);
      if (!match || !codes.includes(Number(match[1]))) throw Error('SMTP rejected: ' + (match?.[1] ?? 'invalid reply'));
      if (match[2] === ' ') return;
    }
    throw Error('SMTP response too long');
  }

  async function command(line, ...codes) {
    await writer.write(encoder.encode(line + '\r\n'));
    await expect(codes);
  }

  async function deliver() {
    await expect([220]);
    await command('EHLO advokatvia.ru', 250);
    await command('AUTH LOGIN', 334);
    await command(encode(sender), 334);
    await command(encode(password), 235);
    await command('MAIL FROM:<' + sender + '>', 250);
    await command('RCPT TO:<' + recipient + '>', 250, 251);
    await command('DATA', 354);
    const body = encode(text).match(/.{1,76}/g).join('\r\n');
    await command([
      'From: ' + sender,
      'To: ' + recipient,
      'Date: ' + new Date().toUTCString(),
      'Message-ID: <' + crypto.randomUUID() + '@advokatvia.ru>',
      'Subject: =?UTF-8?B?' + encode('Новая заявка ADVokatvia') + '?=',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '', body, '.'
    ].join('\r\n'), 250);
  }

  try {
    await Promise.race([deliver(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('SMTP timeout')), 6500);
    })]);
  } finally {
    clearTimeout(timer);
    await socket.close().catch(() => {});
  }
}
