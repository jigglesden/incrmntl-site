// POST / - emails the incrmntl.co contact form to hello@incrmntl.co via Resend (shared INCRMNTL sender).
// Same pattern as the client sites' functions/api/contact.js. Secret: RESEND_API_KEY.
const MAX = { name: 100, email: 200, phone: 40, website: 200, message: 5000 };
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = origin === env.ALLOW_ORIGIN || origin === 'https://www.incrmntl.co' || /^http:\/\/localhost(:\d+)?$/.test(origin);
    const cors = { 'Access-Control-Allow-Origin': allowed ? origin : env.ALLOW_ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
    if (!allowed) return json({ error: 'forbidden' }, 403);

    let data;
    try { data = await request.json(); } catch { return json({ error: 'bad request' }, 400); }
    if (clean(data.company, 100)) return json({ ok: true }); // honeypot

    const f = Object.fromEntries(Object.entries(MAX).map(([k, m]) => [k, clean(data[k], m)]));
    if (!f.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) return json({ error: 'name and a valid email are required' }, 400);

    const subject = `Enquiry from incrmntl.co: ${f.name.replace(/[\r\n]+/g, ' ')}`;
    const text = `Name: ${f.name}\nEmail: ${f.email}\nPhone: ${f.phone || '-'}\nWebsite: ${f.website || '-'}\n\n${f.message || '(no message)'}\n`;
    const html = `<p><strong>Name:</strong> ${esc(f.name)}<br><strong>Email:</strong> ${esc(f.email)}<br><strong>Phone:</strong> ${esc(f.phone || '-')}<br><strong>Website:</strong> ${esc(f.website || '-')}</p><p>${esc(f.message || '(no message)').replace(/\n/g, '<br>')}</p>`;
    if (!env.RESEND_API_KEY) return json({ error: 'email not configured' }, 503);
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: `incrmntl.co <${env.CONTACT_FROM}>`, to: [env.CONTACT_TO], reply_to: f.email, subject, text, html }),
      });
      if (!r.ok) throw new Error(`resend ${r.status}: ${await r.text()}`);
      return json({ ok: true });
    } catch (err) {
      console.error('contact send failed', err && err.message);
      return json({ error: 'send failed' }, 502);
    }
  },
};
