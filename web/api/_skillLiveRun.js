import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { BACKSTORY_MCP_URL } from '../src/lib/pluginFormat.js';

const RECORD_TOOLS = {
  account: ['get_account_status', 'get_recent_account_activity', 'get_engaged_people', 'get_scorecard'],
  opportunity: ['get_opportunity_status', 'get_recent_opportunity_activity', 'get_opportunity_engaged_people', 'get_opportunity_scorecard'],
};
const RECORD_ID_KEYS = {
  account: 'peopleai_account_id',
  opportunity: 'peopleai_opportunity_id',
};
const TOOL_RESULT_LIMIT = 2400;

export class LiveRunError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function readRecordSelection(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 3) return null;
  if (value.some((id) => typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(id))) return null;
  return [...new Set(value)];
}

function lookupJson(result) {
  if (result.structuredContent) return result.structuredContent;
  const text = result.content?.find((part) => part.type === 'text')?.text;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function findRecord(value, depth = 0) {
  if (!value || depth > 4) return null;
  if (typeof value === 'string') {
    try {
      return findRecord(JSON.parse(value), depth + 1);
    } catch {
      return null;
    }
  }
  if (Array.isArray(value)) return value.length === 1 ? findRecord(value[0], depth + 1) : null;
  for (const type of ['opportunity', 'account']) {
    const candidate = value[RECORD_ID_KEYS[type]];
    const id = typeof candidate === 'string' && /^\d+$/.test(candidate) ? Number(candidate) : candidate;
    if (Number.isSafeInteger(id) && id > 0) {
      const name = value[type + '_name'] || value.name;
      return { type, id, name: typeof name === 'string' ? name.slice(0, 120) : '' };
    }
  }
  return findRecord(value.result ?? value.data, depth + 1);
}

function evidenceText(result) {
  const raw = result.structuredContent
    ? JSON.stringify(result.structuredContent)
    : (result.content || []).filter((part) => part.type === 'text').map((part) => part.text).join('\n');
  const redacted = raw.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email redacted]');
  return redacted.length > TOOL_RESULT_LIMIT ? redacted.slice(0, TOOL_RESULT_LIMIT) + ' [excerpt truncated]' : redacted;
}

function connection(headers, demo = false) {
  const deadline = AbortSignal.timeout(45000);
  const client = new Client({ name: 'backstory-skill-builder-live-test', version: '1.0.0' });
  const endpoint = new URL(BACKSTORY_MCP_URL);
  const transport = new StreamableHTTPClientTransport(endpoint, {
    requestInit: { headers, redirect: 'error' },
    fetch: async (url, init) => {
      if (String(url) !== endpoint.href) throw new Error('Unexpected Backstory endpoint');
      const signals = [deadline, init?.signal].filter(Boolean);
      const response = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.any(signals) });
      if (demo && [401, 403].includes(response.status)) throw new LiveRunError(503, 'The Backstory demo connection needs attention.');
      if (response.status === 401) throw new LiveRunError(409, 'Reconnect Backstory to run another live test.');
      if (response.status === 403) throw new LiveRunError(403, 'Backstory denied access. Check the permissions on your Backstory account.');
      return response;
    },
  });
  return {
    connect: () => client.connect(transport, { signal: deadline }),
    call: (name, args) => client.callTool({ name, arguments: args }, { signal: deadline, timeout: 12000 }),
    close: () => client.close(),
  };
}

async function tryRead(client, name, args) {
  try {
    const result = await client.call(name, args);
    return result.isError ? null : result;
  } catch (error) {
    if (error instanceof LiveRunError) throw error;
    return null;
  }
}

export async function readLiveEvidence(token, recordIds, requestedTools, createConnection = connection) {
  return readEvidence(createConnection({ Authorization: 'Bearer ' + token }), recordIds, requestedTools);
}

export function demoConfig(env = process.env) {
  const clientId = env.BACKSTORY_DEMO_MCP_CLIENT_ID?.trim();
  const secret = env.BACKSTORY_DEMO_MCP_CLIENT_SECRET?.trim();
  const configured = readRecordSelection(env.BACKSTORY_DEMO_RECORD_IDS?.split(/[,\s]+/).filter(Boolean));
  if (!clientId || !secret || !configured) return null;
  const recordIds = configured.map((id) => {
    if (!id.startsWith('account:')) return id;
    const match = /^account:([1-9]\d*)$/.exec(id);
    const accountId = Number(match?.[1]);
    return Number.isSafeInteger(accountId) ? accountId : null;
  });
  if (recordIds.includes(null)) return null;
  return { headers: { 'PAI-Client-Id': clientId, 'PAI-Client-Secret': secret }, recordIds };
}

export async function readDemoEvidence(config, requestedTools, createConnection = connection) {
  try {
    return await readEvidence(createConnection(config.headers, true), config.recordIds, requestedTools);
  } catch (error) {
    if (error instanceof LiveRunError && error.status === 422) {
      throw new LiveRunError(422, 'Backstory returned no usable evidence for the configured demo records.');
    }
    throw error;
  }
}

async function readEvidence(client, recordIds, requestedTools) {
  const used = new Set();
  try {
    await client.connect();
    const records = await Promise.all(recordIds.map(async (id, index) => {
      const label = 'Record ' + (index + 1);
      let record;
      if (typeof id === 'number') {
        // Only server-configured demos can use a preapproved Backstory account ID.
        record = { type: 'account', id, name: '' };
      } else {
        const lookup = await tryRead(client, 'find_record_by_crm_id', { crm_id: id });
        record = lookup && findRecord(lookupJson(lookup));
        if (!record) return { label, unavailable: 'Backstory did not return a unique accessible record for this CRM ID.' };
      }
      const supported = RECORD_TOOLS[record.type];
      const preferred = supported.filter((name) => requestedTools.includes(name));
      const names = preferred.length ? preferred.slice(0, 3) : [supported[0]];
      const sources = await Promise.all(names.map(async (tool) => {
        const result = await tryRead(client, tool, { [RECORD_ID_KEYS[record.type]]: record.id });
        const evidence = result ? evidenceText(result) : '';
        if (evidence) used.add(tool);
        return evidence ? { tool, evidence } : { tool, unavailable: 'Backstory did not return data for this source.' };
      }));
      return { label, name: record.name, type: record.type, sources };
    }));

    if (used.size === 0) throw new LiveRunError(422, 'Backstory returned no readable data for those records. Check the CRM IDs and your permissions.');
    return {
      records,
      recordCount: records.filter((item) => item.sources?.some((source) => source.evidence)).length,
      omittedTools: requestedTools.filter((tool) => tool !== 'find_record_by_crm_id' && !used.has(tool)),
    };
  } finally {
    await client.close().catch(() => {});
  }
}
