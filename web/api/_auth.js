import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'backstory_skill_builder_session';
export const OAUTH_COOKIE = 'backstory_skill_builder_oauth';
export const LIVE_COOKIE = '__Host-backstory_skill_builder_live';
export const SESSION_MAX_AGE_SECONDS = 4 * 60 * 60;
export const OAUTH_MAX_AGE_SECONDS = 10 * 60;

const OAUTH_ISSUER = 'https://mcp.backstory.ai';
const AUTHORIZE_URL = `${OAUTH_ISSUER}/authorize`;
const TOKEN_URL = `${OAUTH_ISSUER}/token`;
const MCP_RESOURCE = `${OAUTH_ISSUER}/mcp`;
const LIVE_MAX_AGE_SECONDS = 30 * 60;

const base64url = (value) => Buffer.from(value).toString('base64url');

function authSecret() {
  const secret = process.env.AUTH_SESSION_SECRET;
  if (!secret || secret.length < 32) return null;
  return secret;
}

export function authConfigured() {
  return Boolean(authSecret() && process.env.BACKSTORY_OAUTH_CLIENT_ID && process.env.BACKSTORY_OAUTH_CLIENT_SECRET);
}

export function parseCookies(header = '') {
  return Object.fromEntries(
    String(header)
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const separator = part.indexOf('=');
        if (separator < 0) return [part, ''];
        const name = part.slice(0, separator);
        const value = part.slice(separator + 1);
        try {
          return [name, decodeURIComponent(value)];
        } catch {
          return [name, value];
        }
      }),
  );
}

function sign(payload) {
  const secret = authSecret();
  if (!secret) throw new Error('Authentication is not configured');
  const encoded = base64url(JSON.stringify(payload));
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function unsign(value) {
  const secret = authSecret();
  if (!secret || typeof value !== 'string') return null;
  const separator = value.lastIndexOf('.');
  if (separator < 1) return null;
  const encoded = value.slice(0, separator);
  const supplied = value.slice(separator + 1);
  const expected = createHmac('sha256', secret).update(encoded).digest('base64url');
  const suppliedBuffer = Buffer.from(supplied);
  const expectedBuffer = Buffer.from(expected);
  if (suppliedBuffer.length !== expectedBuffer.length || !timingSafeEqual(suppliedBuffer, expectedBuffer)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function safeReturnTo(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return '/#/skill-builder';
  return value.slice(0, 500);
}

export function requestBaseUrl(req) {
  const configured = process.env.AUTH_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  const host = String(req.headers?.['x-forwarded-host'] || req.headers?.host || '').split(',')[0].trim();
  const protocol = String(req.headers?.['x-forwarded-proto'] || (host.startsWith('localhost') ? 'http' : 'https')).split(',')[0].trim();
  if (!host || !/^[a-z0-9.-]+(?::\d+)?$/i.test(host) || !['http', 'https'].includes(protocol)) return null;
  return `${protocol}://${host}`;
}

export function callbackUrl(req) {
  const base = requestBaseUrl(req);
  return base ? `${base}/api/auth/callback` : null;
}

export function createOAuthTransaction(returnTo = '/#/skill-builder', now = Date.now(), live = false) {
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const transaction = sign({ state, verifier, live, returnTo: safeReturnTo(returnTo), exp: Math.floor(now / 1000) + OAUTH_MAX_AGE_SECONDS });
  return { state, verifier, challenge, transaction };
}

export function readOAuthTransaction(req, now = Date.now()) {
  const value = parseCookies(req.headers?.cookie)[OAUTH_COOKIE];
  const payload = unsign(value);
  if (!payload || typeof payload.state !== 'string' || typeof payload.verifier !== 'string' || payload.exp < Math.floor(now / 1000)) return null;
  return payload;
}

export function createSession(now = Date.now()) {
  return sign({ authenticated: true, sid: randomBytes(24).toString('base64url'), exp: Math.floor(now / 1000) + SESSION_MAX_AGE_SECONDS });
}

export function readSession(req, now = Date.now()) {
  const value = parseCookies(req.headers?.cookie)[SESSION_COOKIE];
  const payload = unsign(value);
  return Boolean(payload?.authenticated === true && payload.exp >= Math.floor(now / 1000));
}

function liveKey(secret) {
  return createHmac('sha256', secret).update('skill-builder live connection v1').digest();
}

export function createLiveCookie(session, grant, now = Date.now()) {
  const expiresIn = Number(grant.expires_in);
  const ttl = Number.isFinite(expiresIn) && expiresIn > 0
    ? Math.floor(Math.min(LIVE_MAX_AGE_SECONDS, expiresIn))
    : LIVE_MAX_AGE_SECONDS;
  return sealLiveConnection(session, { token: grant.access_token }, ttl, now);
}

export function createMcpCredentialsCookie(req, credentials, now = Date.now()) {
  const session = parseCookies(req.headers?.cookie)[SESSION_COOKIE];
  return sealLiveConnection(session, { credentials }, LIVE_MAX_AGE_SECONDS, now);
}

function sealLiveConnection(session, connection, ttl, now) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', liveKey(authSecret()), iv);
  cipher.setAAD(Buffer.from(session));
  const sealed = Buffer.concat([
    cipher.update(JSON.stringify({ ...connection, exp: Math.floor(now / 1000) + ttl }), 'utf8'),
    cipher.final(),
  ]);
  const value = base64url(Buffer.concat([iv, cipher.getAuthTag(), sealed]));
  if (ttl < 1 || value.length > 3800) return clearCookie(LIVE_COOKIE);
  return cookie(LIVE_COOKIE, value, ttl);
}

export function readLiveConnection(req, now = Date.now()) {
  const secret = authSecret();
  const cookies = parseCookies(req.headers?.cookie);
  const session = cookies[SESSION_COOKIE];
  const value = cookies[LIVE_COOKIE];
  if (!secret || !session || !value || value.length > 3800 || !readSession(req, now)) return null;
  try {
    const sealed = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', liveKey(secret), sealed.subarray(0, 12));
    decipher.setAAD(Buffer.from(session));
    decipher.setAuthTag(sealed.subarray(12, 28));
    const payload = JSON.parse(Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]).toString('utf8'));
    if (!Number.isFinite(payload.exp) || payload.exp <= Math.floor(now / 1000)) return null;
    if (typeof payload.token === 'string' && payload.token) return { Authorization: 'Bearer ' + payload.token };
    const { clientId, clientSecret } = payload.credentials || {};
    if (typeof clientId === 'string' && typeof clientSecret === 'string') return { 'PAI-Client-Id': clientId, 'PAI-Client-Secret': clientSecret };
    return null;
  } catch {
    return null;
  }
}

export function requireSkillBuilderAuth(req, res) {
  if (readSession(req)) return true;
  res.setHeader?.('Cache-Control', 'no-store');
  res.status(401).json({ error: 'Sign in with Backstory to use the Skill Builder.' });
  return false;
}

export function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearCookie(name) {
  return `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function authorizationUrl({ challenge, state, redirectUri, live }) {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', process.env.BACKSTORY_OAUTH_CLIENT_ID);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('scope', 'claudeai');
  if (live) url.searchParams.set('resource', MCP_RESOURCE);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

export async function exchangeAuthorizationCode({ code, verifier, redirectUri, live }, fetchImpl = fetch) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: process.env.BACKSTORY_OAUTH_CLIENT_ID,
    client_secret: process.env.BACKSTORY_OAUTH_CLIENT_SECRET,
    code_verifier: verifier,
  });
  if (live) body.set('resource', MCP_RESOURCE);
  const response = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) return null;
  const result = await response.json().catch(() => null);
  if (typeof result?.access_token !== 'string' || !result.access_token) return null;
  return { access_token: result.access_token, expires_in: result.expires_in, token_type: result.token_type };
}

export function sendRedirect(res, location) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.end();
}

export function noStore(res) {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('Pragma', 'no-cache');
}
