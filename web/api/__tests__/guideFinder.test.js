import { expect, it, vi } from 'vitest';
import { guideRequest, recommendGuides } from '../_guideFinder.js';
import { guides, filterGuides } from '../../src/data/setupGuides.js';

it.each([
  ['executive', 'benchmark', 'benchmark'],
  ['seller', 'engagement', 'engagement'],
  ['manager', 'engagement', 'engagement'],
  ['executive', 'engagement', 'executive-engagement'],
  ['ops', 'alert', 'alert'],
  ['ops', 'trends', 'activities'],
  ['executive', 'deals', 'mcp'],
  ['manager', 'risk', 'insights'],
])('prioritizes the right starting point for %s', (role, goal, id) => {
  expect(filterGuides({ role, goal })[0].id).toBe(id);
});

it('filters by type and retains all resources after reset', () => {
  expect(filterGuides({ type: 'API' }).map(g => g.id)).toEqual(['benchmark', 'executive-engagement', 'alert', 'activities', 'api', 'tokens']);
  expect(filterGuides({})).toEqual(guides);
});

it('requires a valid selection or a bounded task', () => {
  const query = { role: '', goal: '', type: '', detail: '' };
  for (const invalid of [{}, { detail: ' '.repeat(4) }, { role: 'bad' }, { detail: 'x'.repeat(501) }]) {
    expect(guideRequest.safeParse({ ...query, ...invalid }).success).toBe(false);
  }
  expect(guideRequest.safeParse({ ...query, detail: 'Help with Slack' }).success).toBe(true);
});

it('passes role and goal to the model, respects resource type and removes duplicates', async () => {
  const matches = ['mcp', 'activities', 'activities', 'tokens'].map(id => ({ id, reason: 'Read this.' }));
  const parse = vi.fn().mockResolvedValue({ parsed_output: { matches } });
  const result = await recommendGuides({ role: 'ops', goal: 'trends', type: 'API', detail: 'weekly' }, { messages: { parse } });
  expect(result.map(m => m.id)).toEqual(['activities', 'tokens']);
  expect(JSON.parse(parse.mock.calls[0][0].messages[0].content)).toMatchObject({ role: 'Revenue operations', goal: 'Compare activity trends', detail: 'weekly' });
});
