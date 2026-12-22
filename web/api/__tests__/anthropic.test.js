import { describe, it, expect, vi } from 'vitest';
import { buildSystemPrompt, normalizeReply, runAssistant, buildMessages } from '../_anthropic.js';

describe('buildSystemPrompt', () => {
  it('includes the surface noun and the catalogue index', () => {
    const p = buildSystemPrompt('workflows', 'RevOps');
    expect(p).toContain('workflow');
    expect(p).toContain('RevOps');
    // an id from the generated index should appear in the inlined catalogue
    expect(p).toMatch(/\d{2}-[a-z-]+/);
  });
  it('handles a missing persona', () => {
    const p = buildSystemPrompt('skills');
    expect(p).toContain('skill');
    expect(p).toContain('Selected audience: Sales');
  });
  it('injects page context when provided', () => {
    const p = buildSystemPrompt('workflows', 'AE', 'The user is on the workflow detail page for "01-sales-digest".');
    expect(p).toContain('Page context:');
    expect(p).toContain('01-sales-digest');
  });
  it('platform surface returns the librarian prompt with both catalogues and strategy', () => {
    const p = buildSystemPrompt('platform');
    expect(p).toContain('Backstory Assistant');
    expect(p.toLowerCase()).toContain('strategy');
    // ids from both generated catalogues appear
    expect(p).toMatch(/\d{2}-[a-z-]+/); // a workflow id
    expect(p).toContain('Signals catalogue');
    expect(p.toLowerCase()).toContain('when a question is vague');
    expect(p).toContain('Selected audience: Sales');
  });
  it('carries scope guardrails and recommendation discipline on every surface', () => {
    for (const surface of ['platform', 'workflows', 'skills']) {
      const p = buildSystemPrompt(surface);
      expect(p).toContain('Scope guardrails');
      expect(p).toContain('Recommendation discipline');
      expect(p.toLowerCase()).toContain('decline');
      // the guardrails live in the stable (cached) block, not the volatile one
      expect(p.indexOf('Scope guardrails')).toBeLessThan(p.indexOf('Session context'));
    }
  });
  it('appends the retrieved block for any surface when provided', () => {
    const block = 'Relevant library detail:\n### Setup guide: Slack\nCreate a Slack app…';
    expect(buildSystemPrompt('platform', null, null, block)).toContain('### Setup guide: Slack');
    expect(buildSystemPrompt('workflows', null, null, block)).toContain('### Setup guide: Slack');
  });
  it('keeps artifact-only n8n instructions out of ordinary chat', () => {
    expect(buildSystemPrompt('platform')).not.toContain('Trigger Webhook');
    expect(buildSystemPrompt('platform', null, null, '', 'artifact')).toContain('Trigger Webhook');
  });
  it('defines truthful formats for every build platform', () => {
    const prompt = buildSystemPrompt('platform', null, null, '', 'artifact');
    expect(prompt).toContain('Workato-exported package .zip');
    expect(prompt).toContain('Zapier does not accept this as reusable workflow JSON');
    expect(prompt).toContain('-claude-workflow-instructions.md');
    expect(prompt).toContain('-openai-workflow-instructions.md');
    expect(prompt).toContain('testPlan');
  });
  it('tailors response guidance to each selected role', () => {
    const parsed = { intent: 'explain', reply: Array(600).fill('word').join(' '), recommendations: [], proposingDraft: false };
    expect(normalizeReply(parsed, 'platform').reply.split(/\s+/)).toHaveLength(500);
    const sales = buildSystemPrompt('platform', null, null, '', 'chat', 'sales');
    const csm = buildSystemPrompt('platform', null, null, '', 'chat', 'csm');
    const marketing = buildSystemPrompt('platform', null, null, '', 'chat', 'marketing');
    const it = buildSystemPrompt('platform', null, null, '', 'chat', 'it');
    expect(sales).toContain('## Deal impact');
    expect(sales).toContain('explain its business effect');
    expect(csm).toContain('## Customer impact');
    expect(csm).toContain('value realization');
    expect(marketing).toContain('## Measurement and handoff');
    expect(marketing).toContain('attribution');
    expect(it).toContain('## Security and operations');
    expect(it).toContain('failure modes');
    for (const prompt of [sales, csm, marketing, it]) {
      expect(prompt).toContain('language, examples, emphasis, and visual structure');
      expect(prompt).toContain('never weaken the artifact itself');
    }
  });
  it('preserves Markdown structure while enforcing response limits', () => {
    const reply = `Here is the setup:\n\n1. **Create the app**\n2. Add \`chat:write\`\n\n- Test it\n- Keep the token safe`;
    const result = normalizeReply({ intent: 'explain', reply, recommendations: [], proposingDraft: false }, 'platform');
    expect(result.reply).toBe(reply);
    expect(buildSystemPrompt('platform')).toContain('readable Markdown');
    expect(buildSystemPrompt('platform')).toContain('Never run headings, steps, or bullets together');
  });
});

describe('normalizeReply', () => {
  it('drops the draft when not proposing one', () => {
    const r = normalizeReply({ intent: 'find', reply: 'hi', recommendations: ['01-sales-digest'], recommendationReasons: [], proposingDraft: false, draft: { title: 't' } }, 'platform');
    expect(r.draft).toBeNull();
    expect(r.recommendations).toEqual(['01-sales-digest']);
  });
  it('keeps the draft when proposing', () => {
    const r = normalizeReply({ reply: 'hi', recommendations: [], proposingDraft: true, draft: { title: 't', summary: 's', stack: 'n8n', spec: 'x' } });
    expect(r.proposingDraft).toBe(true);
    expect(r.draft.title).toBe('t');
  });
  it('is safe on garbage input', () => {
    const r = normalizeReply(null);
    expect(r.reply).toMatch(/./);
    expect(r.recommendations).toEqual([]);
    expect(r.draft).toBeNull();
    expect(r.artifact).toBeNull();
  });
  it('keeps the artifact when building one', () => {
    const r = normalizeReply({
      reply: 'built it',
      recommendations: [],
      proposingDraft: false,
      draft: { title: '', summary: '', stack: '', spec: '' },
      buildsArtifact: true,
      artifact: { platform: 'n8n', filename: 'x.json', language: 'json', content: '{"nodes":[]}' },
    });
    expect(r.buildsArtifact).toBe(true);
    expect(r.artifact.filename).toBe('x.json');
  });
  it('drops the artifact when not building', () => {
    const r = normalizeReply({ reply: 'hi', recommendations: [], proposingDraft: false, draft: {}, buildsArtifact: false, artifact: { content: 'x' } });
    expect(r.artifact).toBeNull();
  });
});

describe('buildMessages', () => {
  it('returns plain text messages when there are no attachments', () => {
    const msgs = buildMessages([{ role: 'user', content: 'hi' }], undefined);
    expect(msgs).toEqual([{ role: 'user', content: 'hi' }]);
  });
  it('attaches image/document/text blocks to the last user message', () => {
    const msgs = buildMessages(
      [
        { role: 'user', content: 'first' },
        { role: 'assistant', content: 'ok' },
        { role: 'user', content: 'use these' },
      ],
      [
        { name: 'shot.png', mediaType: 'image/png', kind: 'image', data: 'AAAA' },
        { name: 'export.json', mediaType: 'application/json', kind: 'text', data: '{"a":1}' },
        { name: 'guide.pdf', mediaType: 'application/pdf', kind: 'document', data: 'BBBB' },
      ],
    );
    const last = msgs[2].content;
    expect(Array.isArray(last)).toBe(true);
    expect(last[0]).toEqual({ type: 'text', text: 'use these' });
    expect(last[1]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } });
    expect(last[2].type).toBe('text');
    expect(last[2].text).toContain('export.json');
    expect(last[3]).toEqual({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'BBBB' } });
    // earlier turns are untouched
    expect(msgs[0]).toEqual({ role: 'user', content: 'first' });
  });
});

describe('runAssistant', () => {
  it('passes the system prompt + messages to the injected client and normalizes the result', async () => {
    const parse = vi.fn().mockResolvedValue({
      parsed_output: { intent: 'find', reply: 'Try 01-sales-digest', recommendations: ['01-sales-digest'], recommendationReasons: [], proposingDraft: false, draft: { title: '', summary: '', stack: '', spec: '' } },
    });
    const client = { messages: { parse } };
    const result = await runAssistant({
      surface: 'workflows',
      messages: [{ role: 'user', content: 'daily summary of my deals' }],
      persona: 'AE',
      client,
    });
    expect(parse).toHaveBeenCalledOnce();
    const arg = parse.mock.calls[0][0];
    const sysText = arg.system.map((b) => b.text).join('\n');
    expect(sysText).toContain('workflow');
    expect(arg.messages[0].content).toContain('daily summary');
    expect(result.recommendations).toEqual(['01-sales-digest']);
    expect(result.draft).toBeNull();
  });

  it('injects a retrieved library-detail block for an on-topic question (real index)', async () => {
    const parse = vi.fn().mockResolvedValue({
      parsed_output: { reply: 'ok', recommendations: [], proposingDraft: false, draft: null, buildsArtifact: false, artifact: null },
    });
    const result = await runAssistant({
      surface: 'platform',
      messages: [{ role: 'user', content: 'How do I set up the Slack bot?' }],
      client: { messages: { parse } },
    });
    expect(result.reply).toBe('ok');
    const arg = parse.mock.calls[0][0];
    const sysText = arg.system.map((b) => b.text).join('\n');
    expect(sysText).toContain('Relevant library detail');
    expect(sysText.toLowerCase()).toContain('slack');
    // Prompt-caching contract: the stable first block carries the breakpoint
    // and must not contain per-turn content; retrieved detail lives in the
    // volatile second block.
    expect(arg.system[0].cache_control).toEqual({ type: 'ephemeral' });
    expect(arg.system[0].text).not.toContain('Relevant library detail');
    expect(arg.system[1].text).toContain('Relevant library detail');
    // Adaptive thinking is set explicitly (Opus 4.8 runs without it when omitted).
    expect(arg.thinking).toEqual({ type: 'adaptive' });
  });
});

describe('setup resources in platform chat', () => {
  it.each([['ops', 'Revenue operations'], ['executive', 'Senior leader'], ['manager', 'Frontline sales manager']])('includes guide choices for %s', (id, name) => {
    const system = buildSystemPrompt('platform', null, null, '', 'chat', id);
    expect(system).toContain('Selected audience: ' + name);
    for (const key of ['activities', 'mcp', 'insights']) expect(system).toContain('"id":"' + key + '"');
  });

  it('keeps approved guide cards separate from workflow recommendations', () => {
    const guideMatches = ['insights', 'insights', 'invalid', 'mcp'].map(id => ({ id, reason: 'Check the evidence.' }));
    const parsed = { intent: 'explain', guideMatches, recommendations: ['01-sales-digest'] };
    const answer = normalizeReply(parsed);
    expect(answer.guideMatches.map(m => m.id)).toEqual(['insights', 'mcp']);
    expect(answer.recommendations).toEqual([]);
    expect(normalizeReply({ ...parsed, proposingDraft: true }).guideMatches).toEqual([]);
    expect(normalizeReply(parsed, 'skills').guideMatches).toEqual([]);
  });
});
