// Zero-dependency Node server: serves the site + a small admin API.
//   node server/server.mjs            (default http://127.0.0.1:3000)
//   PORT=8080 HOST=0.0.0.0 node server/server.mjs
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MEDIA = path.join(DATA, 'media');
const BACKUPS = path.join(DATA, 'backups');
const CONTENT = path.join(DATA, 'content.json');
const ADMIN = path.join(DATA, 'admin.json');
const DEFAULT = path.join(ROOT, 'server', 'default-content.json');
const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';

for (const d of [DATA, MEDIA, BACKUPS]) fs.mkdirSync(d, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};
const UPLOAD_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.svg', '.mp4', '.webm', '.mov', '.mp3', '.ogg', '.wav']);
const PUBLIC_DIRS = new Set(['css', 'js', 'vendor', 'assets', 'admin']);
const MAX_JSON = 5 * 1024 * 1024, MAX_UPLOAD = 300 * 1024 * 1024;

/* ---------------- auth ---------------- */
const sessions = new Map(); // token -> expiry
const fails = new Map();    // ip -> {n, until}
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
const readAdmin = () => { try { return JSON.parse(fs.readFileSync(ADMIN, 'utf8')); } catch { return null; } };
function setPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  fs.writeFileSync(ADMIN, JSON.stringify({ salt, hash: hashPw(pw, salt) }));
  sessions.clear();
}
const checkPw = (pw) => {
  const a = readAdmin(); if (!a) return false;
  const x = Buffer.from(hashPw(pw, a.salt), 'hex'), y = Buffer.from(a.hash, 'hex');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const cookie = (req) => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
function authed(req) {
  const t = cookie(req).sid; const exp = t && sessions.get(t);
  if (!exp) return false;
  if (exp < Date.now()) { sessions.delete(t); return false; }
  return true;
}
const isLocal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

/* ---------------- helpers ---------------- */
const send = (res, code, body, headers = {}) => {
  const isObj = body !== null && typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(code, { 'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
};
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(Object.assign(new Error('Too large'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const safeName = (n) => path.basename(String(n)).replace(/[^\w.\-]+/g, '_').replace(/^\.+/, '').slice(-120);
const readContent = () => { try { return JSON.parse(fs.readFileSync(CONTENT, 'utf8')); } catch { return JSON.parse(fs.readFileSync(DEFAULT, 'utf8')); } };

async function listMedia() {
  const out = [];
  const walk = async (dir, urlBase, tag, deletable) => {
    let ents = []; try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (!e.isFile()) continue;
      const ext = path.extname(e.name).toLowerCase(); if (!MIME[ext] || ext === '.js' || ext === '.css' || ext === '.html' || ext === '.json') continue;
      const st = await fsp.stat(path.join(dir, e.name));
      out.push({ url: `${urlBase}/${e.name}`, name: e.name, size: st.size, type: ext.match(/mp4|webm|mov/) ? 'video' : ext.match(/mp3|ogg|wav/) ? 'audio' : 'image', source: tag, deletable, mtime: st.mtimeMs });
    }
  };
  await walk(MEDIA, 'media', 'uploads', true);
  await walk(path.join(ROOT, 'assets', 'img'), 'assets/img', 'built-in', false);
  await walk(path.join(ROOT, 'assets', 'video'), 'assets/video', 'built-in', false);
  return out.sort((a, b) => (a.deletable === b.deletable ? b.mtime - a.mtime : a.deletable ? -1 : 1));
}

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  const mutating = m !== 'GET' && m !== 'HEAD';
  if (mutating && req.headers['x-requested-with'] !== 'admin') return send(res, 403, { error: 'Missing X-Requested-With header' });

  if (p === '/api/content' && m === 'GET') return send(res, 200, readContent(), { 'Cache-Control': 'no-cache' });
  if (p === '/api/me' && m === 'GET') return send(res, 200, { setup: !!readAdmin(), authed: authed(req), local: isLocal(req) });

  if (p === '/api/setup' && m === 'POST') {
    if (readAdmin()) return send(res, 409, { error: 'Password already set' });
    if (!isLocal(req)) return send(res, 403, { error: 'First-time setup is only allowed from this computer (localhost).' });
    const { password } = JSON.parse((await readBody(req, 4096)).toString() || '{}');
    if (typeof password !== 'string' || password.length < 8) return send(res, 400, { error: 'Use at least 8 characters.' });
    setPassword(password);
    return login(req, res);
  }
  if (p === '/api/login' && m === 'POST') {
    const ip = req.socket.remoteAddress, f = fails.get(ip);
    if (f && f.until > Date.now()) return send(res, 429, { error: `Too many attempts. Try again in ${Math.ceil((f.until - Date.now()) / 1000)}s.` });
    const { password } = JSON.parse((await readBody(req, 4096)).toString() || '{}');
    if (!readAdmin()) return send(res, 409, { error: 'Set a password first.' });
    if (!checkPw(String(password || ''))) {
      const n = (f?.n || 0) + 1; fails.set(ip, { n, until: n >= 5 ? Date.now() + 60000 : 0 });
      return send(res, 401, { error: 'Wrong password.' });
    }
    fails.delete(ip);
    return login(req, res);
  }
  if (p === '/api/logout' && m === 'POST') { const t = cookie(req).sid; sessions.delete(t); return send(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict' }); }

  // everything below needs a session
  if (!authed(req)) return send(res, 401, { error: 'Not signed in' });

  if (p === '/api/password' && m === 'POST') {
    const { current, next } = JSON.parse((await readBody(req, 4096)).toString() || '{}');
    if (!checkPw(String(current || ''))) return send(res, 401, { error: 'Current password is wrong.' });
    if (typeof next !== 'string' || next.length < 8) return send(res, 400, { error: 'Use at least 8 characters.' });
    setPassword(next); return login(req, res);
  }
  if (p === '/api/content' && m === 'PUT') {
    let data; try { data = JSON.parse((await readBody(req, MAX_JSON)).toString()); } catch (e) { return send(res, e.code === 413 ? 413 : 400, { error: 'Invalid or oversized JSON.' }); }
    if (!data || typeof data !== 'object' || Array.isArray(data) || !data.site || !data.hero) return send(res, 400, { error: 'Content must be an object with at least "site" and "hero".' });
    if (fs.existsSync(CONTENT)) await fsp.copyFile(CONTENT, path.join(BACKUPS, `content-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
    const old = (await fsp.readdir(BACKUPS)).filter((f) => f.startsWith('content-')).sort();
    for (const f of old.slice(0, Math.max(0, old.length - 30))) await fsp.unlink(path.join(BACKUPS, f)).catch(() => {});
    await safeWrite(CONTENT, JSON.stringify(data, null, 2));
    return send(res, 200, { ok: true, savedAt: Date.now() });
  }
  if (p === '/api/default' && m === 'GET') return send(res, 200, JSON.parse(fs.readFileSync(DEFAULT, 'utf8')));
  if (p === '/api/backups' && m === 'GET') return send(res, 200, (await fsp.readdir(BACKUPS)).filter((f) => f.startsWith('content-')).sort().reverse());
  if (p === '/api/backups' && m === 'POST') {
    const { name } = JSON.parse((await readBody(req, 4096)).toString() || '{}');
    const f = path.join(BACKUPS, safeName(name)); if (!f.startsWith(BACKUPS) || !fs.existsSync(f)) return send(res, 404, { error: 'No such backup' });
    return send(res, 200, JSON.parse(await fsp.readFile(f, 'utf8')));
  }
  if (p === '/api/media' && m === 'GET') return send(res, 200, await listMedia());
  if (p === '/api/upload' && m === 'POST') {
    const name = safeName(url.searchParams.get('name') || 'upload'); const ext = path.extname(name).toLowerCase();
    if (!UPLOAD_EXT.has(ext)) return send(res, 415, { error: `File type ${ext || '(none)'} is not allowed.` });
    let buf; try { buf = await readBody(req, MAX_UPLOAD); } catch { return send(res, 413, { error: 'File too large (300 MB max).' }); }
    if (!buf.length) return send(res, 400, { error: 'Empty file.' });
    const final = `${Date.now().toString(36)}-${name}`;
    await fsp.writeFile(path.join(MEDIA, final), buf);
    return send(res, 200, { url: `media/${final}`, name: final, size: buf.length });
  }
  if (p === '/api/media' && m === 'DELETE') {
    const f = path.join(MEDIA, safeName(url.searchParams.get('name') || '')); if (!f.startsWith(MEDIA) || !fs.existsSync(f)) return send(res, 404, { error: 'Not found' });
    await fsp.unlink(f); return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Unknown endpoint' });
}
function login(req, res) {
  const t = crypto.randomBytes(32).toString('hex'); sessions.set(t, Date.now() + 12 * 3600e3);
  return send(res, 200, { ok: true }, { 'Set-Cookie': `sid=${t}; Path=/; Max-Age=43200; HttpOnly; SameSite=Strict` });
}

/* Atomic write with a plain-write fallback (rename can fail with EBUSY/EPERM on some Windows drives). */
async function safeWrite(file, text) {
  const tmp = file + '.tmp';
  try {
    await fsp.writeFile(tmp, text);
    for (let i = 0; i < 3; i++) { try { await fsp.rename(tmp, file); return; } catch (e) { if (i === 2) throw e; await new Promise((r) => setTimeout(r, 80)); } }
  } catch {
    await fsp.writeFile(file, text);
    await fsp.unlink(tmp).catch(() => {});
  }
}

/* ---------------- static ---------------- */
function resolveFile(pathname) {
  let rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (rel === '' ) rel = 'index.html';
  if (rel === 'admin' || rel === 'admin/') rel = 'admin/index.html';
  const top = rel.split('/')[0];
  let abs;
  if (top === 'media') abs = path.join(MEDIA, rel.slice(6));
  else if (rel === 'index.html') abs = path.join(ROOT, 'index.html');
  else if (PUBLIC_DIRS.has(top)) abs = path.join(ROOT, rel);
  else return null;
  const base = top === 'media' ? MEDIA : ROOT;
  if (!path.resolve(abs).startsWith(base + path.sep) && path.resolve(abs) !== path.join(ROOT, 'index.html')) return null;
  return path.resolve(abs);
}
function serveStatic(req, res, url) {
  if (url.pathname === '/admin') { res.writeHead(302, { Location: '/admin/' + url.search }); return res.end(); }
  let abs; try { abs = resolveFile(url.pathname); } catch { abs = null; }
  if (!abs) return send(res, 404, 'Not found');
  fs.stat(abs, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    const ext = path.extname(abs).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes',
      'Cache-Control': /\.(html|json)$/.test(ext) || url.pathname.startsWith('/admin') || url.pathname.startsWith('/js') || url.pathname.startsWith('/css') ? 'no-cache' : 'public, max-age=3600' };
    if (ext === '.svg') headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
    if (url.pathname.startsWith('/admin')) headers['X-Frame-Options'] = 'SAMEORIGIN';
    const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    if (range) {
      let s = range[1] ? +range[1] : st.size - +range[2], e = range[1] && range[2] ? +range[2] : st.size - 1;
      if (s > e || s >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      e = Math.min(e, st.size - 1);
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${s}-${e}/${st.size}`, 'Content-Length': e - s + 1 });
      return req.method === 'HEAD' ? res.end() : fs.createReadStream(abs, { start: s, end: e }).pipe(res);
    }
    res.writeHead(200, { ...headers, 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(abs).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return serveStatic(req, res, url);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, { error: 'Server error' }); else res.end();
  }
});
// Browsers reuse idle sockets; Node's 5s default makes a click after a short pause hit a closing socket and hang.
server.keepAliveTimeout = 65000; server.headersTimeout = 66000; server.requestTimeout = 0;
server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`\n  Site   → http://${shown}:${PORT}/\n  Admin  → http://${shown}:${PORT}/admin/${readAdmin() ? '' : '   (first visit: choose a password)'}\n`);
});
