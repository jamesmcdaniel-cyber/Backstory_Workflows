import { describe, expect, it, vi } from 'vitest';
import { demoConfig, readDemoEvidence } from '../_skillLiveRun.js';
import { runPackagedSkill } from '../_skillRuntime.js';
import { parseRequest } from '../plugin-builder.js';

const request = {
  stage: 'demo-run', platform: 'claude', useCase: 'Review the same account each run',
  sampleRequest: 'Put action first', format: 'brief', tools: ['get_account_status', 'update_account'],
  files: [{ path: 'SKILL.md', content: 'Follow the packaged workflow.' }, { path: 'scripts/build_brief.py', content: 'print("render")' }],
};

const config = demoConfig({
  BACKSTORY_DEMO_MCP_CLIENT_ID: 'demo-only', BACKSTORY_DEMO_MCP_CLIENT_SECRET: 'demo-placeholder',
  BACKSTORY_DEMO_RECORD_IDS: 'APPROVED-1',
});

describe('packaged demo runs', () => {
  it('rejects caller-selected demo IDs and excludes paths outside the skill', () => {
    expect(parseRequest(request).files.get('SKILL.md')).toBe(request.files[0].content);
    expect(parseRequest({ ...request, recordIds: ['OUTSIDE-DEMO'] })).toBeNull();
    expect(parseRequest({ ...request, files: [...request.files, { path: '../settings.json', content: '{}' }] })).toBeNull();
    expect(parseRequest({ ...request, files: [...request.files, request.files[0]] })).toBeNull();
    expect(demoConfig({ BACKSTORY_DEMO_MCP_CLIENT_ID: 'demo' })).toBeNull();
  });

  it('uses the same configured record for the original and revised run and excludes mutations', async () => {
    const call = vi.fn(async (name) => ({ structuredContent: name === 'find_record_by_crm_id'
      ? { peopleai_account_id: 17, account_name: 'Approved sample' } : { update: 'Follow-up booked' } }));
    const connection = vi.fn(() => ({ connect: vi.fn(), call, close: vi.fn().mockResolvedValue() }));
    const first = await readDemoEvidence(config, request.tools, connection);
    const revised = await readDemoEvidence(config, ['get_account_status'], connection);
    expect(connection).toHaveBeenCalledWith(config.headers, true);
    expect(first).toMatchObject({ recordCount: 1, omittedTools: ['update_account'] });
    expect(revised.recordCount).toBe(1);
    expect(call.mock.calls).toEqual([
      ['find_record_by_crm_id', { crm_id: 'APPROVED-1' }], ['get_account_status', { peopleai_account_id: 17 }],
      ['find_record_by_crm_id', { crm_id: 'APPROVED-1' }], ['get_account_status', { peopleai_account_id: 17 }],
    ]);
  });

  it('accepts a Backstory account ID only in the server-side allowlist', async () => {
    const env = { BACKSTORY_DEMO_MCP_CLIENT_ID: 'demo-only', BACKSTORY_DEMO_MCP_CLIENT_SECRET: 'demo-placeholder' };
    const approved = demoConfig({ ...env, BACKSTORY_DEMO_RECORD_IDS: 'account:23784561234' });
    expect(demoConfig({ ...env, BACKSTORY_DEMO_RECORD_IDS: 'account:invalid' })).toBeNull();
    expect(demoConfig({ ...env, BACKSTORY_DEMO_RECORD_IDS: 'account:9007199254740992' })).toBeNull();
    const call = vi.fn().mockResolvedValue({ structuredContent: { update: 'Follow-up booked' } });
    const connection = () => ({ connect: vi.fn(), call, close: vi.fn().mockResolvedValue() });
    const result = await readDemoEvidence(approved, ['get_account_status'], connection);
    expect(result.recordCount).toBe(1);
    expect(call.mock.calls).toEqual([['get_account_status', { peopleai_account_id: 23784561234 }]]);
    expect(parseRequest({ ...request, recordIds: ['account:23784561234'] })).toBeNull();
  });

  it('passes the current skill and evidence into the sandbox and returns the script-produced brief', async () => {
    const upload = vi.fn(async ({ file }) => {
      const bundle = JSON.parse(await file.text());
      expect(bundle['SKILL.md']).toBe('Revised skill');
      expect(bundle['scripts/build_brief.py']).toBe('print("render")');
      return { id: 'input-id' };
    });
    const blocks = (id, command, artifacts = []) => [
      { type: 'server_tool_use', name: 'bash_code_execution', id, input: { command } },
      { type: 'bash_code_execution_tool_result', tool_use_id: id, content: { type: 'bash_code_execution_result', return_code: 0, content: artifacts } },
    ];
    const create = vi.fn()
      .mockResolvedValueOnce({ stop_reason: 'pause_turn', container: { id: 'sandbox-one' }, content: blocks('read', 'cat skill/SKILL.md') })
      .mockResolvedValueOnce({ stop_reason: 'end_turn', content: [
        ...blocks('render', 'python3 skill/scripts/build_brief.py records.json "$OUTPUT_DIR/delivery.html" && ls "$OUTPUT_DIR"', [{ file_id: 'brief-id' }]),
        { type: 'text', text: '### Next steps\nFollow-up booked.' },
      ] });
    const brief = { items: [], computed: { levels: {} } };
    const files = {
      upload, delete: vi.fn(),
      retrieveMetadata: vi.fn().mockResolvedValue({ filename: 'delivery.html', size_bytes: 20000, downloadable: true }),
      download: vi.fn().mockResolvedValue(new Response(`\nconst DATA = ${JSON.stringify(brief)};\n`)),
    };
    const revised = parseRequest({ ...request, files: [{ path: 'SKILL.md', content: 'Revised skill' }, request.files[1]] });
    const evidence = { records: [{ label: 'Demo 1', sources: [{ tool: 'get_account_status', evidence: 'Follow-up booked' }] }], recordCount: 1, omittedTools: [] };
    const result = await runPackagedSkill(revised, evidence, { beta: { files, messages: { create } } });
    expect(create.mock.calls[0][0]).toMatchObject({ tools: [{ name: 'code_execution' }] });
    expect(JSON.parse(create.mock.calls[0][0].messages[0].content[1].text)).toMatchObject({ evidence, testRequest: 'Put action first' });
    expect(create.mock.calls[1][0].container).toBe('sandbox-one');
    expect(result).toMatchObject({ recordCount: 1, brief, execution: { opened: true, executedScripts: ['scripts/build_brief.py'], pendingScripts: [] } });
    expect(files.delete.mock.calls.map(([id]) => id)).toEqual(['input-id', 'brief-id']);
  });
});
