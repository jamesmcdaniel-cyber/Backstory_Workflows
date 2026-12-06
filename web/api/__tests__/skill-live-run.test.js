import { afterEach, describe, expect, it, vi } from 'vitest';
import { readLiveEvidence } from '../_skillLiveRun.js';
import { runLiveDelivery } from '../_pluginBuilder.js';
import handler, { parseRequest } from '../plugin-builder.js';
import { createSession, SESSION_COOKIE } from '../_auth.js';

const request = {
  stage: 'live-run', platform: 'claude', useCase: 'Review the selected deals',
  skillInstructions: 'Write a dated summary.', format: 'ranked',
  sampleRequest: 'Focus on missing next steps', recordIds: ['CRM-101'],
  tools: ['fetch_records', 'get_opportunity_status'], confirmed: true,
};

afterEach(() => vi.unstubAllGlobals());

describe('live skill tests', () => {
  it('requires confirmation, instructions, and one to three explicit record IDs', () => {
    const { confirmed, ...validated } = request;
    expect(parseRequest(request)).toMatchObject(validated);
    expect(confirmed).toBe(true);
    expect(parseRequest({ ...request, confirmed: false })).toBeNull();
    expect(parseRequest({ ...request, recordIds: ['a', 'b', 'c', 'd'] })).toBeNull();
    expect(parseRequest({ ...request, recordIds: ['Select all'] })).toBeNull();
    expect(parseRequest({ ...request, skillInstructions: '' })).toBeNull();
  });

  it('blocks a site-only session and cross-origin requests before contacting Backstory', async () => {
    vi.stubEnv('AUTH_SESSION_SECRET', 'test-session-secret-that-is-longer-than-thirty-two-characters');
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-provider-key');
    vi.stubEnv('AUTH_BASE_URL', 'https://workflows.backstory.ai');
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const headers = { cookie: SESSION_COOKIE + '=' + createSession() };
    const response = () => ({
      code: 200, headers: {},
      setHeader(name, value) { this.headers[name] = value; },
      status(code) { this.code = code; return this; },
      json(body) { this.body = body; },
    });
    try {
      const notConnected = response();
      await handler({ method: 'POST', headers, body: request }, notConnected);
      expect(notConnected).toMatchObject({ code: 409, body: { reconnect: true }, headers: { 'Cache-Control': 'no-store, private' } });
      const crossOrigin = response();
      await handler({ method: 'POST', headers: { ...headers, origin: 'https://example.org' }, body: request }, crossOrigin);
      expect(crossOrigin.code).toBe(403);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('uses the delegated bearer and only reads the explicitly selected record', async () => {
    const actions = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      expect(String(url)).toBe('https://mcp.backstory.ai/mcp');
      expect(new Headers(init.headers).get('authorization')).toBe('Bearer delegated-token');
      const message = JSON.parse(init.body);
      if (message.method === 'notifications/initialized') return new Response(null, { status: 202 });
      if (message.method === 'initialize') {
        return Response.json({ jsonrpc: '2.0', id: message.id, result: {
          protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'test', version: '1' },
        } });
      }
      expect(message.method).toBe('tools/call');
      actions.push(message.params);
      const result = message.params.name === 'find_record_by_crm_id'
        ? { result: { peopleai_opportunity_id: 42, peopleai_account_id: 91, opportunity_name: 'Example renewal' } }
        : { result: 'Buyer follow-up on Dec 3. Contact: example@example.com.' };
      return Response.json({ jsonrpc: '2.0', id: message.id, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } });
    }));
    const evidence = await readLiveEvidence({ Authorization: 'Bearer delegated-token' }, request.recordIds, request.tools);
    expect(actions).toEqual([
      { name: 'find_record_by_crm_id', arguments: { crm_id: 'CRM-101' } },
      { name: 'get_opportunity_status', arguments: { peopleai_opportunity_id: 42 } },
    ]);
    expect(evidence).toMatchObject({ recordCount: 1, omittedTools: ['fetch_records'] });
    expect(JSON.stringify(evidence)).toContain('Dec 3');
    expect(JSON.stringify(evidence)).not.toMatch(/example@example.com|delegated-token/);
  });

  it('gives the provider scoped evidence and the latest instructions without tools', async () => {
    const create = vi.fn().mockResolvedValue({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Backstory status showed a follow-up.' }] });
    const evidence = { recordCount: 1, records: [{ label: 'Record 1' }], omittedTools: [] };
    const result = await runLiveDelivery(request, evidence, { beta: { messages: { create } } });
    expect(result.recordCount).toBe(1);
    const options = create.mock.calls[0][0];
    expect(options.tools).toBeUndefined();
    expect(JSON.parse(options.messages[0].content)).toMatchObject({ skillInstructions: request.skillInstructions, selectedSample: evidence });
  });
});
