import { clearCookie, createMcpCredentialsCookie, LIVE_COOKIE, noStore, requestBaseUrl, requireSkillBuilderAuth } from '../_auth.js';
import { LiveRunError, verifyLiveConnection } from '../_skillLiveRun.js';

function credential(value) {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  return /^[\x21-\x7e]{1,512}$/.test(clean) ? clean : null;
}

export default async function handler(req, res) {
  noStore(res);
  if (!['POST', 'DELETE'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed' });
  if (!requireSkillBuilderAuth(req, res)) return;
  const origin = req.headers?.origin;
  if (!origin || req.headers?.['sec-fetch-site'] === 'cross-site' || origin !== requestBaseUrl(req)) {
    return res.status(403).json({ error: 'Open the Skill Builder to manage your Backstory connection.' });
  }
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', clearCookie(LIVE_COOKIE));
    return res.status(200).json({ liveConnected: false });
  }

  const clientId = credential(req.body?.clientId);
  const clientSecret = credential(req.body?.clientSecret);
  if (!clientId || !clientSecret) return res.status(400).json({ error: 'Enter your Backstory MCP client ID and client secret.' });

  try {
    await verifyLiveConnection({ 'PAI-Client-Id': clientId, 'PAI-Client-Secret': clientSecret });
    res.setHeader('Set-Cookie', createMcpCredentialsCookie(req, { clientId, clientSecret }));
    return res.status(200).json({ liveConnected: true });
  } catch (error) {
    if (error instanceof LiveRunError) {
      return res.status(403).json({ error: error.status === 409 ? 'Backstory did not accept these MCP credentials.' : error.message });
    }
    return res.status(502).json({ error: 'The builder could not verify the Backstory MCP connection. Try again in a moment.' });
  }
}
