import { authConfigured, authorizationUrl, callbackUrl, cookie, createOAuthTransaction, noStore, OAUTH_COOKIE, OAUTH_MAX_AGE_SECONDS, readSession, sendRedirect } from '../_auth.js';

export default function handler(req, res) {
  noStore(res);
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!authConfigured()) return res.status(503).json({ error: 'Backstory sign-in is not configured.' });
  const redirectUri = callbackUrl(req);
  if (!redirectUri) return res.status(400).json({ error: 'Invalid request host.' });
  const returnTo = Array.isArray(req.query?.returnTo) ? req.query.returnTo[0] : req.query?.returnTo;
  const live = req.query?.live === '1' && readSession(req) && req.headers?.['sec-fetch-site'] !== 'cross-site';
  const transaction = createOAuthTransaction(returnTo, Date.now(), live);
  res.setHeader('Set-Cookie', cookie(OAUTH_COOKIE, transaction.transaction, OAUTH_MAX_AGE_SECONDS));
  return sendRedirect(res, authorizationUrl({ challenge: transaction.challenge, state: transaction.state, redirectUri, live }));
}
