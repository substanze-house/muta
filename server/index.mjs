import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ImapFlow } from 'imapflow';
import { createDAVClient } from 'tsdav';
import ICAL from 'ical.js';

const CURRENT_DIR = typeof __filename !== 'undefined' ? path.dirname(__filename) : path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.MUTA_ROOT || path.resolve(CURRENT_DIR, '..');
const DIST = path.join(ROOT, 'dist');

function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
}
loadEnv();

const PORT = Number(process.env.PORT || 4400);
const PUBLIC_URL = process.env.PUBLIC_URL || `http://127.0.0.1:${PORT}`;
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const LOCAL_MODEL = process.env.LOCAL_MODEL || 'qwen2.5:7b-instruct-q5_K_M';
const sessions = new Map();
const states = new Map();

const providers = {
  google: {
    name: 'Google',
    configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: 'openid email profile https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly',
    redirect: `${PUBLIC_URL}/auth/google/callback`,
  },
  microsoft: {
    name: 'Microsoft',
    configured: Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET),
    clientId: process.env.MICROSOFT_CLIENT_ID,
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scopes: 'openid profile email offline_access https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/Calendars.Read',
    redirect: `${PUBLIC_URL}/auth/microsoft/callback`,
  },
};

function cookie(req, name) {
  return (req.headers.cookie || '').split(';').map(v => v.trim()).find(v => v.startsWith(`${name}=`))?.slice(name.length + 1);
}

function session(req, res) {
  let sid = cookie(req, 'muta_sid');
  if (!sid || !sessions.has(sid)) {
    sid = crypto.randomBytes(24).toString('base64url');
    sessions.set(sid, { createdAt: Date.now(), tokens: {}, icloud: null });
    res.setHeader('Set-Cookie', `muta_sid=${sid}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`);
  }
  return sessions.get(sid);
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function body(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function base64url(buffer) {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pkce() {
  const verifier = base64url(crypto.randomBytes(32));
  const challenge = base64url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

function oauthUrl(provider, state, challenge) {
  const p = providers[provider];
  const params = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirect,
    response_type: 'code',
    scope: p.scopes,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'consent',
  });
  return `${p.authUrl}?${params}`;
}

async function exchange(provider, code, verifier) {
  const p = providers[provider];
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: p.redirect,
    client_id: p.clientId,
    client_secret: p.clientSecret,
    code_verifier: verifier,
  });
  const response = await fetch(p.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error_description || data.error || 'OAuth token error');
  return data;
}

async function accessToken(provider, sess) {
  const token = sess.tokens[provider];
  if (!token) return null;
  if (token.expires_at > Date.now() + 60_000) return token.access_token;
  if (!token.refresh_token) return token.access_token;
  const p = providers[provider];
  const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: token.refresh_token, client_id: p.clientId, client_secret: p.clientSecret });
  const response = await fetch(p.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error_description || 'Token refresh error');
  token.access_token = data.access_token;
  token.expires_at = Date.now() + (data.expires_in || 3600) * 1000;
  if (data.refresh_token) token.refresh_token = data.refresh_token;
  return token.access_token;
}

async function googleMail(token) {
  const list = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10', { headers: { Authorization: `Bearer ${token}` } });
  const data = await list.json();
  if (!list.ok) throw new Error(data.error?.message || 'Gmail error');
  const messages = [];
  for (const item of data.messages || []) {
    const r = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`, { headers: { Authorization: `Bearer ${token}` } });
    const m = await r.json();
    if (!r.ok) continue;
    const header = name => m.payload?.headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';
    messages.push({ id: item.id, from: header('From'), subject: header('Subject'), date: header('Date'), snippet: m.snippet || '', source: 'Gmail' });
  }
  return messages;
}

async function googleCalendar(token) {
  const now = new Date().toISOString();
  const end = new Date(Date.now() + 14 * 864e5).toISOString();
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(now)}&timeMax=${encodeURIComponent(end)}&maxResults=20`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Calendar error');
  return (data.items || []).map(e => ({ id: e.id, title: e.summary || '(sin título)', start: e.start?.dateTime || e.start?.date, end: e.end?.dateTime || e.end?.date, location: e.location || '', source: 'Google Calendar' }));
}

async function microsoftMail(token) {
  const response = await fetch('https://graph.microsoft.com/v1.0/me/messages?$top=10&$select=subject,from,receivedDateTime,bodyPreview', { headers: { Authorization: `Bearer ${token}` } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Outlook error');
  return (data.value || []).map(m => ({ id: m.id, from: m.from?.emailAddress?.name || m.from?.emailAddress?.address || '', subject: m.subject || '', date: m.receivedDateTime || '', snippet: m.bodyPreview || '', source: 'Outlook' }));
}

async function microsoftCalendar(token) {
  const start = new Date().toISOString();
  const end = new Date(Date.now() + 14 * 864e5).toISOString();
  const url = `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${encodeURIComponent(start)}&endDateTime=${encodeURIComponent(end)}&$top=20&$select=subject,start,end,location,id`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Calendar error');
  return (data.value || []).map(e => ({ id: e.id, title: e.subject || '(sin título)', start: e.start?.dateTime, end: e.end?.dateTime, location: e.location?.displayName || '', source: 'Outlook' }));
}

async function icloudMail(credentials) {
  const client = new ImapFlow({ host: 'imap.mail.me.com', port: 993, secure: true, auth: { user: credentials.appleId, pass: credentials.appPassword }, logger: false });
  await client.connect();
  const messages = [];
  try {
    const lock = await client.getMailboxLock('INBOX');
    try {
      let count = 0;
      for await (const msg of client.fetch('1:*', { envelope: true, bodyStructure: true }, { uid: true })) {
        if (!msg.envelope) continue;
        messages.push({ id: String(msg.uid), from: msg.envelope.from?.[0]?.address || '', subject: msg.envelope.subject || '', date: msg.envelope.date?.toISOString() || '', snippet: '', source: 'iCloud' });
        count++;
        if (count >= 10) break;
      }
    } finally { lock.release(); }
  } finally { await client.logout(); }
  return messages.reverse();
}

async function icloudCalendar(credentials) {
  const client = await createDAVClient({ serverUrl: 'https://caldav.icloud.com', credentials: { username: credentials.appleId, password: credentials.appPassword }, authMethod: 'Basic', defaultAccountType: 'caldav' });
  const calendars = await client.fetchCalendars();
  const events = [];
  const start = new Date();
  const end = new Date(Date.now() + 14 * 864e5);
  for (const calendar of calendars.slice(0, 5)) {
    const objects = await client.fetchCalendarObjects({ calendar, timeRange: { start: start.toISOString(), end: end.toISOString() } });
    for (const object of objects) {
      try {
        const comp = new ICAL.Component(ICAL.parse(object.data));
        for (const vevent of comp.getAllSubcomponents('vevent')) {
          const event = new ICAL.Event(vevent);
          events.push({ id: `${calendar.url}-${event.uid}`, title: event.summary || '(sin título)', start: event.startDate.toJSDate().toISOString(), end: event.endDate.toJSDate().toISOString(), location: event.location || '', source: 'iCloud' });
        }
      } catch { /* skip malformed event */ }
    }
  }
  return events.slice(0, 30);
}

function numericTokens(value) {
  return (String(value).match(/\d+(?:[.,]\d+)?/g) || []).map(token => Number(token.replace(',', '.')));
}

function verifiedText(text, caseData) {
  const allowed = new Set(numericTokens(JSON.stringify(caseData)));
  return numericTokens(text).every(value => allowed.has(value));
}

async function handleApi(req, res, url) {
  const sess = session(req, res);
  if (url.pathname === '/api/health') return json(res, 200, { ok: true });
  if (url.pathname === '/api/providers') {
    return json(res, 200, {
      google: { configured: providers.google.configured, connected: Boolean(sess.tokens.google) },
      microsoft: { configured: providers.microsoft.configured, connected: Boolean(sess.tokens.microsoft) },
      icloud: { configured: true, connected: Boolean(sess.icloud) },
    });
  }
  if (url.pathname === '/api/draft' && req.method === 'POST') {
    const input = await body(req);
    if (!input.case) return json(res, 400, { error: 'Falta el caso.' });
    const c = input.case;
    const prompt = [
      'Eres Mut, agente de empresa de Muta. Redacta una explicación breve en español para un aprobador humano.',
      'No cambies cifras, nombres ni la propuesta. No inventes datos. No digas que has ejecutado nada.',
      'No sumes ni recalcules. No escribas totales que no aparezcan literalmente en la propuesta. Si mencionas una cifra, debe estar en el caso.',
      'Usa solo la evidencia y la propuesta. Máximo 90 palabras. Tono profesional y claro.',
      `Caso: ${c.title || ''}`,
      `Resumen: ${c.summary || ''}`,
      `Evidencia: ${(c.evidence || []).map(e => `${e.label}: ${e.detail}`).join(' | ')}`,
      `Propuesta: ${c.proposal || ''}`,
      `Riesgo: ${c.risk || ''}`,
      `Importe: ${c.amount || 0}`,
    ].join('\n');
    try {
      const response = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: LOCAL_MODEL, stream: false, messages: [{ role: 'system', content: 'Eres Mut. Explicas con precisión, sin inventar y sin ejecutar acciones.' }, { role: 'user', content: prompt }], options: { temperature: 0.2, num_ctx: 4096, num_predict: 180 } }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Ollama ${response.status}`);
      const text = data.message?.content?.trim();
      if (!text) throw new Error('El modelo no devolvió texto.');
      if (!verifiedText(text, c)) return json(res, 422, { error: 'El modelo añadió cifras no verificadas. No se muestra el texto.' });
      return json(res, 200, { text, model: LOCAL_MODEL });
    } catch (error) {
      return json(res, 503, { error: `Modelo local no disponible (${LOCAL_MODEL}): ${error.message}` });
    }
  }
  if (url.pathname === '/api/icloud/connect' && req.method === 'POST') {
    const input = await body(req);
    if (!input.appleId || !input.appPassword) return json(res, 400, { error: 'Apple ID y contraseña de aplicación son obligatorios.' });
    try {
      await icloudMail({ appleId: input.appleId, appPassword: input.appPassword });
      sess.icloud = { appleId: input.appleId, appPassword: input.appPassword };
      return json(res, 200, { ok: true });
    } catch (error) {
      return json(res, 401, { error: `iCloud rechazó la conexión: ${error.message}` });
    }
  }
  if (url.pathname === '/api/mail') {
    try {
      if (sess.icloud) return json(res, 200, { messages: await icloudMail(sess.icloud), provider: 'iCloud' });
      for (const provider of ['google', 'microsoft']) {
        const token = await accessToken(provider, sess);
        if (token) return json(res, 200, { messages: provider === 'google' ? await googleMail(token) : await microsoftMail(token), provider });
      }
      return json(res, 401, { error: 'No hay correo conectado.' });
    } catch (error) { return json(res, 500, { error: error.message }); }
  }
  if (url.pathname === '/api/calendar') {
    try {
      if (sess.icloud) return json(res, 200, { events: await icloudCalendar(sess.icloud), provider: 'iCloud' });
      for (const provider of ['google', 'microsoft']) {
        const token = await accessToken(provider, sess);
        if (token) return json(res, 200, { events: provider === 'google' ? await googleCalendar(token) : await microsoftCalendar(token), provider });
      }
      return json(res, 401, { error: 'No hay calendario conectado.' });
    } catch (error) { return json(res, 500, { error: error.message }); }
  }
  return false;
}

async function handleAuth(req, res, url) {
  const match = url.pathname.match(/^\/auth\/(google|microsoft)\/(start|callback)$/);
  if (!match) return false;
  const [, provider, action] = match;
  const p = providers[provider];
  if (!p.configured) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Falta configurar ${p.name}. Revisa docs/OAUTH-SETUP.md y .env.`);
    return true;
  }
  if (action === 'start') {
    const state = crypto.randomBytes(20).toString('base64url');
    const { verifier, challenge } = pkce();
    states.set(state, { provider, verifier, at: Date.now() });
    res.writeHead(302, { Location: oauthUrl(provider, state, challenge) });
    res.end();
    return true;
  }
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  const saved = state ? states.get(state) : null;
  if (!saved || saved.provider !== provider || Date.now() - saved.at > 10 * 60_000 || !code) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Estado OAuth inválido o caducado. Vuelve a intentarlo.');
    return true;
  }
  states.delete(state);
  try {
    const data = await exchange(provider, code, saved.verifier);
    const sess = session(req, res);
    sess.tokens[provider] = { ...data, expires_at: Date.now() + (data.expires_in || 3600) * 1000 };
    res.writeHead(302, { Location: `/?connected=${provider}` });
    res.end();
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`No se pudo completar ${p.name}: ${error.message}`);
  }
  return true;
}

function serveStatic(req, res, url) {
  let file = path.join(DIST, decodeURIComponent(url.pathname));
  if (url.pathname === '/' || !path.extname(file)) file = path.join(DIST, 'index.html');
  if (!file.startsWith(DIST) || !fs.existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', PUBLIC_URL);
  try {
    if (url.pathname.startsWith('/api/')) {
      const handled = await handleApi(req, res, url);
      if (handled === false) json(res, 404, { error: 'Not found' });
      return;
    }
    if (await handleAuth(req, res, url)) return;
    serveStatic(req, res, url);
  } catch (error) {
    json(res, 500, { error: error.message });
  }
});

const parentPid = Number(process.env.MUTA_PARENT_PID || 0);
if (parentPid) {
  setInterval(() => {
    try { process.kill(parentPid, 0); }
    catch { process.exit(0); }
  }, 2000).unref();
}

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Muta en http://127.0.0.1:${PORT}`);
  console.log(`Google: ${providers.google.configured ? 'configurado' : 'sin configurar'} · Microsoft: ${providers.microsoft.configured ? 'configurado' : 'sin configurar'} · iCloud: listo`);
});
