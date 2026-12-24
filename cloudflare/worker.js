// Serves the site and emails each booking to Mayor.
const PRICES = {
  '8 pictures + 1 video': 300,
  '12 pictures + 1 video': 350,
  '15 pictures + 1 video': 400,
  '20 pictures + 2 videos': 500,
  '25 pictures + 2 videos': 600,
};
const REQUIRED = ['package', 'shoot', 'date', 'time', 'name', 'phone', 'email', 'location'];
const reply = (ok, status, error) => Response.json(error ? { ok, error } : { ok }, { status });
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);

async function book(request, env) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return reply(false, 403, 'wrong site');
  const raw = await request.text();
  if (raw.length > 8000) return reply(false, 413, 'too long');
  let data;
  try { data = JSON.parse(raw); } catch { return reply(false, 400, 'bad request'); }
  if (!data || typeof data !== 'object') return reply(false, 400, 'bad request');

  const b = {};
  for (const k of REQUIRED) {
    b[k] = clean(data[k], 200).replace(/\n/g, ' ');
    if (!b[k]) return reply(false, 400, `missing ${k}`);
  }
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(b.email)) return reply(false, 400, 'bad email');
  // The price comes from this list, not from the browser.
  if (!Object.hasOwn(PRICES, b.package)) return reply(false, 400, 'unknown package');
  const price = PRICES[b.package];
  const notes = clean(data.notes, 2000);

  const text = [
    'New booking request from mayorshot.ca', '',
    `Name: ${b.name}`, `Phone: ${b.phone}`, `Email: ${b.email}`, '',
    `Package: ${b.package}`, `Shoot: ${b.shoot}`, `Date: ${b.date}`, `Time: ${b.time}`, `Location: ${b.location}`, '',
    `Price: $${price}`, `Deposit to expect by e-transfer: $${price / 2}`, `Left to pay on the day: $${price / 2}`, '',
    `Notes: ${notes || 'none'}`, '',
    'Check that the date is open, then reply to this email to answer the client.', '',
    'If the date is open, you can copy this:', '',
    `Hi ${b.name.split(' ')[0]}, ${b.date} is open. To lock it in, send the $${price / 2} deposit by Interac e-Transfer to ${env.BOOKING_EMAIL}. Put your name and the date in the message. The other $${price / 2} is due on the day of the shoot, before we start.`,
  ].join('\n');

  try {
    await env.EMAIL.send({
      from: { email: env.FROM_EMAIL, name: 'Mayor Shot bookings' },
      to: env.BOOKING_EMAIL,
      replyTo: b.email,
      subject: `New booking: ${b.name}, ${b.date}`,
      text,
    });
  } catch (e) {
    console.error('booking email failed', e?.code, e?.message);
    return reply(false, 502, 'email failed');
  }
  return reply(true, 200);
}

// iPhones only play video when the server can send part of a file.
async function video(request, env) {
  const res = await env.ASSETS.fetch(request);
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  if (res.status !== 200 || !m || (!m[1] && !m[2]) || request.method !== 'GET') {
    const out = new Response(res.body, res);
    if (res.status === 200) out.headers.set('Accept-Ranges', 'bytes');
    return out;
  }
  const all = await res.arrayBuffer();
  const size = all.byteLength;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  const headers = new Headers(res.headers);
  headers.set('Accept-Ranges', 'bytes');
  if (start > end || start >= size) {
    headers.delete('Content-Length');
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(all.slice(start, end + 1), { status: 206, headers });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/book') return request.method === 'POST' ? book(request, env) : reply(false, 405, 'post only');
    if (pathname.startsWith('/video/')) return video(request, env);
    return env.ASSETS.fetch(request);
  },
};
