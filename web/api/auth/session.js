import { authConfigured, noStore, readLiveConnection, readSession } from '../_auth.js';

export default function handler(req, res) {
  noStore(res);
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  return res.status(200).json({
    authenticated: readSession(req),
    configured: authConfigured(),
    liveConnected: Boolean(readLiveConnection(req)),
  });
}
