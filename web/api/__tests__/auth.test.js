import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import callbackHandler from '../auth/callback.js';
import logoutHandler from '../auth/logout.js';
import sessionHandler from '../auth/session.js';
import startHandler from '../auth/start.js';
import {
  createOAuthTransaction,
  createSession,
  OAUTH_COOKIE,
  readSession,
  safeReturnTo,
  SESSION_COOKIE,
} from '../_auth.js';

function mockRes() {
  return {
    statusCode: 0,
    body: null,
    ended: false,
    headers: {},
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { this.ended = true; return this; },
  };
}

function cookieValue(setCookie, name) {
  const line = (Array.isArray(setCookie) ? setCookie : [setCookie]).find((item) => item.startsWith(`${name}=`));
  return decodeURIComponent(line.split(';')[0].slice(name.length + 1));
}

beforeEach(() => {
  vi.stubEnv('AUTH_SESSION_SECRET', 'test-session-secret-that-is-longer-than-thirty-two-characters');
  vi.stubEnv('BACKSTORY_OAUTH_CLIENT_ID', 'client-id');
  vi.stubEnv('BACKSTORY_OAUTH_CLIENT_SECRET', 'client-secret');
  vi.stubEnv('AUTH_BASE_URL', 'https://workflows.backstory.ai');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Backstory auth cookies', () => {
  it('accepts an untampered session and rejects a changed one', () => {
    const session = createSession();
    expect(readSession({ headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(session)}` } })).toBe(true);
    const tampered = `${session.slice(0, -1)}${session.endsWith('a') ? 'b' : 'a'}`;
    expect(readSession({ headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(tampered)}` } })).toBe(false);
  });

  it('rejects external return URLs', () => {
    expect(safeReturnTo('//evil.example/path')).toBe('/#/skill-builder');
    expect(safeReturnTo('https://evil.example')).toBe('/#/skill-builder');
    expect(safeReturnTo('/#/skill-builder\r\nX-Test: injected')).toBe('/#/skill-builder');
    expect(safeReturnTo('/#/skill-builder')).toBe('/#/skill-builder');
  });
});

describe('Backstory auth endpoints', () => {
  it('starts OAuth with PKCE, state, and a protected transaction cookie', () => {
    const res = mockRes();
    startHandler({ method: 'GET', headers: {}, query: { returnTo: '/#/skill-builder' } }, res);
    const location = new URL(res.headers.location);
    expect(res.statusCode).toBe(302);
    expect(location.origin + location.pathname).toBe('https://mcp.backstory.ai/authorize');
    expect(location.searchParams.get('client_id')).toBe('client-id');
    expect(location.searchParams.get('redirect_uri')).toBe('https://workflows.backstory.ai/api/auth/callback');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    expect(location.searchParams.get('state')).toBeTruthy();
    expect(location.searchParams.get('code_challenge')).toBeTruthy();
    expect(res.headers['set-cookie']).toContain('HttpOnly; Secure; SameSite=Lax');
  });

  it('creates a session only after Backstory accepts the authorization code', async () => {
    const transaction = createOAuthTransaction('/#/skill-builder');
    const tokenFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: 'backstory-access-token', token_type: 'Bearer' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', tokenFetch);
    const res = mockRes();
    await callbackHandler({
      method: 'GET',
      headers: { cookie: `${OAUTH_COOKIE}=${encodeURIComponent(transaction.transaction)}` },
      query: { state: transaction.state, code: 'authorization-code' },
    }, res);
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('/#/skill-builder');
    expect(tokenFetch).toHaveBeenCalledOnce();
    const tokenRequest = tokenFetch.mock.calls[0][1];
    expect(String(tokenRequest.body)).toContain('code_verifier=');
    expect(String(tokenRequest.body)).toContain('client_secret=client-secret');
    const session = cookieValue(res.headers['set-cookie'], SESSION_COOKIE);
    expect(readSession({ headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(session)}` } })).toBe(true);
  });

  it('rejects a mismatched state without contacting the token endpoint', async () => {
    const transaction = createOAuthTransaction('/#/skill-builder');
    const tokenFetch = vi.fn();
    vi.stubGlobal('fetch', tokenFetch);
    const res = mockRes();
    await callbackHandler({
      method: 'GET',
      headers: { cookie: `${OAUTH_COOKIE}=${encodeURIComponent(transaction.transaction)}` },
      query: { state: 'wrong-state', code: 'authorization-code' },
    }, res);
    expect(res.statusCode).toBe(400);
    expect(tokenFetch).not.toHaveBeenCalled();
  });

  it('reports the session and clears it on logout', () => {
    const session = createSession();
    const sessionRes = mockRes();
    sessionHandler({ method: 'GET', headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(session)}` } }, sessionRes);
    expect(sessionRes.body).toEqual({ authenticated: true, configured: true });

    const logoutRes = mockRes();
    logoutHandler({ method: 'POST', headers: {}, query: {} }, logoutRes);
    expect(logoutRes.statusCode).toBe(200);
    expect(logoutRes.headers['set-cookie'].join(' ')).toContain('Max-Age=0');
  });
});
