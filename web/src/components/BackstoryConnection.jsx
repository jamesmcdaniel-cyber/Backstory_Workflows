import { useState } from 'react';
import { Button } from './ui/Button';

const fieldClass = 'mt-1 block w-full rounded-lg border border-ac-light-gray bg-white px-3 py-2 text-ac-dark';

export function BackstoryConnection({ connected, onConnectionChange, signInUrl, disabled }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function changeConnection(method, credentials) {
    if (pending || disabled) return false;
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/auth/mcp-connection', {
        method,
        cache: 'no-store',
        ...(credentials && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'The Backstory connection did not update. Try again.');
      onConnectionChange(result.liveConnected === true);
      return true;
    } catch (requestError) {
      setError(requestError instanceof TypeError ? 'The Backstory connection did not update. Try again.' : requestError.message);
      return false;
    } finally {
      setPending(false);
    }
  }

  async function connect(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (await changeConnection('POST', { clientId: data.get('clientId'), clientSecret: data.get('clientSecret') })) form.reset();
  }

  if (connected === null) return <p role="status" className="mt-2">Checking your Backstory connection…</p>;
  return (
    <div className="mt-2">
      {connected ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span role="status" className="font-semibold text-ac-success">Backstory MCP connected</span>
          <Button type="button" variant="ghost" size="sm" disabled={pending || disabled} onClick={() => changeConnection('DELETE')}>
            {pending ? 'Disconnecting…' : 'Disconnect'}
          </Button>
        </div>
      ) : (
        <>
          <Button as="a" href={signInUrl} size="sm" variant="secondary">Connect with Backstory sign-in</Button>
          <details className="mt-3">
            <summary className="cursor-pointer font-semibold text-ac-dark">Use my MCP client credentials</summary>
            <form className="mt-3 space-y-3" onSubmit={connect}>
              <fieldset disabled={pending || disabled} className="space-y-3">
                <label className="block font-medium text-ac-dark">
                  MCP client ID
                  <input name="clientId" type="text" autoComplete="off" spellCheck={false} maxLength={512} required className={fieldClass} />
                </label>
                <label className="block font-medium text-ac-dark">
                  MCP client secret
                  <input name="clientSecret" type="password" autoComplete="off" maxLength={512} required className={fieldClass} />
                </label>
                <Button type="submit" size="sm">{pending ? 'Connecting…' : 'Connect MCP'}</Button>
              </fieldset>
              <p className="text-xs leading-5">Use credentials issued for Backstory MCP. The connection expires after 30 minutes.</p>
            </form>
          </details>
        </>
      )}
      {error && <p role="alert" className="mt-2 text-ac-coral-dark">{error}</p>}
    </div>
  );
}
