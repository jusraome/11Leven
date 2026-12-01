const crypto = require('crypto');
const revokedTokens = new Set();
const attempts = new Map();
const SESSION_HOURS = 8;

function signingSecret() {
  const pwd = process.env.ADMIN_PASSWORD || '';
  return crypto.createHash('sha256').update(`11leven-admin-session::${pwd}`).digest();
}
function signPayload(payloadB64) {
  return crypto.createHmac('sha256', signingSecret()).update(payloadB64).digest('hex');
}
function createSessionToken() {
  const payload = {
    exp: Date.now() + SESSION_HOURS * 60 * 60_000,
    nonce: crypto.randomBytes(16).toString('hex')
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}
function verifySessionToken(token) {
  if (!token || revokedTokens.has(token) || !process.env.ADMIN_PASSWORD) return false;
  const parts = String(token).split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  const expected = signPayload(payloadB64);
  if (!safeEqual(sig, expected)) return false;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    return Boolean(payload && typeof payload.exp === 'number' && payload.exp > Date.now());
  } catch {
    return false;
  }
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map((part) => {
    const [key, ...value] = part.trim().split('=');
    return [key, decodeURIComponent(value.join('='))];
  }));
}
function safeEqual(left, right) {
  const a = Buffer.from(String(left)); const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function currentSession(req) {
  const token = cookies(req).admin_session;
  return verifySessionToken(token) ? token : null;
}
function requireAdmin(req, res, next) {
  if (!currentSession(req)) return res.status(401).json({ error: 'Debes iniciar sesión como administrador.' });
  next();
}
function login(req, res) {
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured) return res.status(503).json({ error: 'La contraseña de administrador no está configurada.' });
  const key = req.ip; const state = attempts.get(key) || { count: 0, blockedUntil: 0 };
  if (state.blockedUntil > Date.now()) return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos.' });
  if (!safeEqual(req.body.password || '', configured)) {
    state.count += 1;
    if (state.count >= 5) { state.count = 0; state.blockedUntil = Date.now() + 15 * 60_000; }
    attempts.set(key, state);
    return res.status(401).json({ error: 'Contraseña incorrecta.' });
  }
  attempts.delete(key);
  const token = createSessionToken();
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `admin_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_HOURS * 3600}${secure}`);
  res.json({ authenticated: true });
}
function logout(req, res) {
  const token = currentSession(req); if (token) revokedTokens.add(token);
  res.setHeader('Set-Cookie', 'admin_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.status(204).end();
}
module.exports = { requireAdmin, login, logout, currentSession };
