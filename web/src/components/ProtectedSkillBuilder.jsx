import { useEffect, useState } from 'react';
import { LockKeyhole, LogIn } from 'lucide-react';
import { Button } from './ui/Button';

const SIGN_IN_URL = '/api/auth/start?returnTo=%2F%23%2Fskill-builder';

function GateMessage({ configured, retry }) {
  return (
    <section className="mx-auto flex min-h-[calc(100vh-74px)] max-w-2xl items-center px-5 py-16 sm:px-8">
      <div className="w-full rounded-2xl border border-ac-light-gray bg-ac-card p-7 shadow-card sm:p-10">
        <div className="mb-5 grid h-11 w-11 place-items-center rounded-xl bg-ac-coral/12 text-ac-coral-dark">
          <LockKeyhole size={21} aria-hidden="true" />
        </div>
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-ac-med-gray">Protected by Backstory</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ac-dark">Sign in to open Skill Builder</h1>
        <p className="mt-3 max-w-xl text-[15px] leading-7 text-ac-dark-secondary">
          Skill Builder is available to Backstory employees and customers. Continue with the same Backstory account you use for Backstory MCP.
        </p>
        <div className="mt-7">
          {configured === false ? (
            <div role="alert" className="rounded-xl border border-ac-warning/30 bg-ac-warning/10 p-4 text-[14px] leading-6 text-ac-dark-secondary">
              Backstory sign-in is temporarily unavailable. Please try again shortly.
              <button type="button" onClick={retry} className="ml-2 font-medium text-ac-coral-dark underline underline-offset-2">Retry</button>
            </div>
          ) : (
            <a href={SIGN_IN_URL} className="inline-flex no-underline">
              <Button as="span"><LogIn size={16} aria-hidden="true" /> Continue with Backstory</Button>
            </a>
          )}
        </div>
        <p className="mt-5 text-[12.5px] leading-5 text-ac-med-gray">Your Backstory password is entered only on Backstory's sign-in page. This site never receives it.</p>
      </div>
    </section>
  );
}

export function ProtectedSkillBuilder({ children }) {
  const [status, setStatus] = useState({ loading: true, authenticated: false, configured: true });

  const check = () => {
    setStatus((current) => ({ ...current, loading: true }));
    fetch('/api/auth/session', { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
      .then(async (response) => {
        if (!response.ok) throw new Error('session unavailable');
        return response.json();
      })
      .then((result) => setStatus({ loading: false, authenticated: result.authenticated === true, configured: result.configured !== false }))
      .catch(() => setStatus({ loading: false, authenticated: false, configured: false }));
  };

  useEffect(check, []);

  if (status.loading) {
    return <div className="grid min-h-[calc(100vh-74px)] place-items-center font-mono text-[11px] uppercase tracking-[0.14em] text-ac-med-gray">Checking Backstory access…</div>;
  }
  if (!status.authenticated) return <GateMessage configured={status.configured} retry={check} />;
  return (
    <>
      <div className="mx-auto flex max-w-7xl justify-end px-5 pt-4 sm:px-8">
        <a href="/api/auth/logout?returnTo=%2F%23%2F" className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ac-med-gray underline-offset-4 hover:text-ac-coral-dark hover:underline">Sign out of Skill Builder</a>
      </div>
      {children}
    </>
  );
}
