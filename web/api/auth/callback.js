import { callbackUrl, clearCookie, cookie, createLiveCookie, createSession, exchangeAuthorizationCode, LIVE_COOKIE, noStore, OAUTH_COOKIE, readOAuthTransaction, safeReturnTo, sendRedirect, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from '../_auth.js';

export default async function handler(req, res) {
  noStore(res);
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const transaction = readOAuthTransaction(req);
  const state = Array.isArray(req.query?.state) ? req.query.state[0] : req.query?.state;
  const code = Array.isArray(req.query?.code) ? req.query.code[0] : req.query?.code;
  if (!transaction || !state || state !== transaction.state || !code) {
    res.setHeader('Set-Cookie', clearCookie(OAUTH_COOKIE));
    return res.status(400).json({ error: 'Backstory sign-in could not be verified. Please start again.' });
  }
  const redirectUri = callbackUrl(req);
  const grant = redirectUri && await exchangeAuthorizationCode({ code, verifier: transaction.verifier, redirectUri, live: transaction.live }).catch(() => null);
  if (!grant) {
    res.setHeader('Set-Cookie', clearCookie(OAUTH_COOKIE));
    return res.status(401).json({ error: 'Backstory sign-in was not accepted. Please start again.' });
  }
  const session = createSession();
  const bearer = !grant.token_type || /^bearer$/i.test(grant.token_type);
  res.setHeader('Set-Cookie', [
    clearCookie(OAUTH_COOKIE),
    cookie(SESSION_COOKIE, session, SESSION_MAX_AGE_SECONDS),
    transaction.live && bearer ? createLiveCookie(session, grant) : clearCookie(LIVE_COOKIE),
  ]);
  return sendRedirect(res, safeReturnTo(transaction.returnTo));
}
