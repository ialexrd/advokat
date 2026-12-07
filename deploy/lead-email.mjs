import { connect } from 'cloudflare:sockets';

const sender = 'zayavk@advokatvia.ru';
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

  async function expect(codes, stage) {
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
      if (!match || !codes.includes(Number(match[1]))) {
        const reason = line.toLowerCase();
        const category = ['spf', 'dkim', 'dmarc', 'relay', 'blocked', 'rejected', 'sender', 'recipient', 'spam', 'denied', 'policy', 'domain', 'mailbox'].filter(word => reason.includes(word)).join(', ');
        throw Error('SMTP rejected at ' + stage + ': ' + (match?.[1] ?? 'invalid reply') + (category ? ' (' + category + ')' : ''));
      }
      if (match[2] === ' ') return;
    }
    throw Error('SMTP response too long');
  }

  async function command(stage, line, ...codes) {
    await writer.write(encoder.encode(line + '\r\n'));
    await expect(codes, stage);
  }

  async function deliver() {
    await expect([220], 'greeting');
    await command('hello', 'EHLO advokatvia.ru', 250);
    await command('auth', 'AUTH LOGIN', 334);
    await command('username', encode(sender), 334);
    await command('password', encode(password), 235);
    await command('sender', 'MAIL FROM:<' + sender + '>', 250);
    await command('recipient', 'RCPT TO:<' + recipient + '>', 250, 251);
    await command('data', 'DATA', 354);
    const body = encode(text).match(/.{1,76}/g).join('\r\n');
    await command('message', [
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
