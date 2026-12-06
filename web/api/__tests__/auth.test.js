import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import callbackHandler from '../auth/callback.js';
import logoutHandler from '../auth/logout.js';
import mcpConnectionHandler from '../auth/mcp-connection.js';
import sessionHandler from '../auth/session.js';
import startHandler from '../auth/start.js';
import {
  createLiveCookie,
  createOAuthTransaction,
  createSession,
  LIVE_COOKIE,
  OAUTH_COOKIE,
  readLiveConnection,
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
  it('encrypts the delegated token and binds it to the sign-in and expiration', () => {
    const now = Date.now();
    const session = createSession(now);
    const sealed = createLiveCookie(session, { access_token: 'synthetic-bearer', expires_in: 60 }, now);
    const value = cookieValue(sealed, LIVE_COOKIE);
    expect(sealed).toContain('HttpOnly; Secure; SameSite=Lax; Max-Age=60');
    expect(sealed).not.toContain('synthetic-bearer');
    const request = (cookie) => ({ headers: { cookie: SESSION_COOKIE + '=' + cookie + '; ' + LIVE_COOKIE + '=' + value } });
    expect(readLiveConnection(request(session), now)).toEqual({ Authorization: 'Bearer synthetic-bearer' });
    expect(readLiveConnection(request(session), now + 61000)).toBeNull();
    expect(readLiveConnection(request(createSession(now)), now)).toBeNull();
  });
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
  it('keeps a live token when the sign-in was started in live mode', async () => {
    const start = mockRes();
    startHandler({
      method: 'GET',
      headers: { cookie: SESSION_COOKIE + '=' + createSession() },
      query: { live: '1', returnTo: '/#/skill-builder?for=chatgpt&liveTest=1' },
    }, start);
    const transaction = cookieValue(start.headers['set-cookie'], OAUTH_COOKIE);
    const params = new URL(start.headers.location).searchParams;
    expect(params.get('resource')).toBe('https://mcp.backstory.ai/mcp');
    const state = params.get('state');
    const fetch = vi.fn().mockResolvedValue(Response.json({ access_token: 'live-test-token', expires_in: 300, token_type: 'Bearer' }));
    vi.stubGlobal('fetch', fetch);
    const callback = mockRes();
    await callbackHandler({
      method: 'GET',
      headers: { cookie: OAUTH_COOKIE + '=' + transaction },
      query: { state, code: 'test-code' },
    }, callback);
    const cookies = callback.headers['set-cookie'];
    expect(fetch.mock.calls[0][1].body.get('resource')).toBe('https://mcp.backstory.ai/mcp');
    const cookie = [SESSION_COOKIE, LIVE_COOKIE].map((name) => name + '=' + cookieValue(cookies, name)).join('; ');
    expect(readLiveConnection({ headers: { cookie } })).toEqual({ Authorization: 'Bearer live-test-token' });
    expect(callback.headers.location).toBe('/#/skill-builder?for=chatgpt&liveTest=1');
    const sessionRes = mockRes();
    sessionHandler({ method: 'GET', headers: { cookie } }, sessionRes);
    expect(sessionRes.body).toEqual({ authenticated: true, configured: true, liveConnected: true });
  });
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
    expect(sessionRes.body).toEqual({ authenticated: true, configured: true, liveConnected: false });

    const logoutRes = mockRes();
    logoutHandler({ method: 'POST', headers: {}, query: {} }, logoutRes);
    expect(logoutRes.statusCode).toBe(200);
    expect(logoutRes.headers['set-cookie'].join(' ')).toContain('Max-Age=0');
  });

  it('connects user-owned MCP credentials without fetching records and clears them on disconnect', async () => {
    const body = { clientId: 'test-mcp-client-id', clientSecret: 'test-mcp-client-secret' };
    const provider = vi.fn(async (url, init) => {
      expect(String(url)).toBe('https://mcp.backstory.ai/mcp');
      expect(new Headers(init.headers).get('PAI-Client-Id')).toBe(body.clientId);
      expect(new Headers(init.headers).get('PAI-Client-Secret')).toBe(body.clientSecret);
      const message = JSON.parse(init.body);
      if (message.method === 'notifications/initialized') return new Response(null, { status: 202 });
      if (message.method === 'initialize') {
        return Response.json({ jsonrpc: '2.0', id: message.id, result: {
          protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'test', version: '1' },
        } });
      }
      expect(message.method).toBe('tools/list');
      return Response.json({ jsonrpc: '2.0', id: message.id, result: { tools: [{ name: 'find_record_by_crm_id', inputSchema: { type: 'object' } }] } });
    });
    vi.stubGlobal('fetch', provider);
    const session = `${SESSION_COOKIE}=${createSession()}`;
    const headers = { cookie: session, origin: 'https://workflows.backstory.ai' };
    const blocked = mockRes();
    await mcpConnectionHandler({ method: 'POST', headers: { ...headers, origin: 'https://outside.test' }, body }, blocked);
    expect(blocked.statusCode).toBe(403);
    expect(provider).not.toHaveBeenCalled();

    const connected = mockRes();
    await mcpConnectionHandler({ method: 'POST', headers, body }, connected);
    expect(connected.body).toEqual({ liveConnected: true });
    const sealed = connected.headers['set-cookie'];
    expect(sealed).toContain('HttpOnly; Secure; SameSite=Lax; Max-Age=1800');
    expect(sealed).not.toContain(body.clientSecret);
    const liveCookie = `${LIVE_COOKIE}=${cookieValue(sealed, LIVE_COOKIE)}`;
    const request = { headers: { ...headers, cookie: `${session}; ${liveCookie}` } };
    expect(readLiveConnection(request)).toEqual({ 'PAI-Client-Id': body.clientId, 'PAI-Client-Secret': body.clientSecret });
    expect(readLiveConnection({ headers: { cookie: `${SESSION_COOKIE}=${createSession()}; ${liveCookie}` } })).toBeNull();

    const disconnected = mockRes();
    await mcpConnectionHandler({ ...request, method: 'DELETE' }, disconnected);
    expect(disconnected.body).toEqual({ liveConnected: false });
    expect(disconnected.headers['set-cookie']).toContain(`${LIVE_COOKIE}=;`);
  });
});
