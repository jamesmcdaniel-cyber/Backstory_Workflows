import { clearCookie, LIVE_COOKIE, noStore, OAUTH_COOKIE, safeReturnTo, sendRedirect, SESSION_COOKIE } from '../_auth.js';

export default function handler(req, res) {
  noStore(res);
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  res.setHeader('Set-Cookie', [clearCookie(SESSION_COOKIE), clearCookie(OAUTH_COOKIE), clearCookie(LIVE_COOKIE)]);
  if (req.method === 'POST') return res.status(200).json({ authenticated: false });
  const returnTo = Array.isArray(req.query?.returnTo) ? req.query.returnTo[0] : req.query?.returnTo;
  return sendRedirect(res, safeReturnTo(returnTo || '/#/'));
}
