// Chat delivery: takes the chat form from www.papier-restaurierung.at and e-mails it through Resend.
// Secrets: RESEND_KEY, TO_ADDRESS (the only address this ever mails). See README.md.
const ORIGIN = 'https://www.papier-restaurierung.at';
const FROM = 'Chat papier-restaurierung.at <nachricht@chat.papier-restaurierung.at>';
const MAX_FILES = 10;
const MAX_BYTES = 10 * 1024 * 1024;
// Same types as the chat's file chooser (images, Office, PDF).
const FILE_TYPES = /\.(jpe?g|png|gif|webp|avif|heic|heif|tiff?|bmp|pdf|docx?|pptx?|xlsx?)$/i;

const reply = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': ORIGIN, Vary: 'Origin' },
});
const refuse = (status, error) => reply(status, { ok: false, error });

export default {
  async fetch(request, env) {
    if (request.headers.get('Origin') !== ORIGIN) return refuse(403, 'origin');
    if (request.method !== 'POST') return refuse(405, 'method');
    if (Number(request.headers.get('Content-Length')) > MAX_BYTES + 200000) return refuse(413, 'size');
    const ip = request.headers.get('CF-Connecting-IP') || '';
    if (!(await env.LIMIT.limit({ key: ip })).success) return refuse(429, 'rate');

    let form;
    try { form = await request.formData(); } catch { return refuse(400, 'form'); }
    const field = (name, max) => String(form.get(name) ?? '').trim().slice(0, max);
    if (field('_honey', 10)) return reply(200, { ok: true }); // spam bot: pretend success, send nothing
    const name = field('name', 100).replace(/\s+/g, ' ');
    const email = field('email', 200);
    const message = field('message', 20000);
    const files = form.getAll('file').filter((f) => typeof f !== 'string');
    if (!name || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email) || (!message && !files.length)) return refuse(400, 'fields');
    if (files.length > MAX_FILES || files.reduce((n, f) => n + f.size, 0) > MAX_BYTES) return refuse(413, 'size');
    if (!files.every((f) => FILE_TYPES.test(f.name) || /^image\/(?!svg)/.test(f.type))) return refuse(415, 'type');

    // The JSON is put together from pieces so the (base64) files are never copied through JSON.stringify:
    // the free plan allows very little CPU time per request.
    const mail = JSON.stringify({
      from: FROM,
      to: [env.TO_ADDRESS],
      reply_to: email,
      subject: `Chat-Nachricht von ${name}`,
      text: `${message || '(nur Anhang)'}\n\n-- \nName: ${name}\nE-Mail: ${email}\n` +
        (files.length ? `Anhänge: ${files.map((f) => f.name).join(', ')}\n` : '') +
        'Gesendet über den Chat auf www.papier-restaurierung.at. „Antworten“ geht direkt an diese Person.\n',
    });
    const parts = [mail.slice(0, -1)];
    for (const [i, f] of files.entries()) {
      parts.push(i ? ',' : ',"attachments":[', `{"filename":${JSON.stringify(f.name.slice(-150))},"content":"`,
        new Uint8Array(await f.arrayBuffer()).toBase64(), '"}');
    }
    if (files.length) parts.push(']');
    parts.push('}');
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_KEY}`, 'Content-Type': 'application/json' },
      body: new Blob(parts),
    });
    if (!res.ok) {
      console.error('resend', res.status, (await res.text()).slice(0, 300));
      return refuse(502, 'mail');
    }
    return reply(200, { ok: true });
  },
};
