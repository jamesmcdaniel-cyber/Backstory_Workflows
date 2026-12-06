import { useEffect, useId, useRef, useState } from 'react';
import { FlaskConical, Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { pluginBuilderRequest } from '../lib/assistant';
import { Button } from './ui/Button';

const markdownComponents = {
  table: ({ children }) => <div className="overflow-x-auto"><table className="w-full text-left">{children}</table></div>,
  th: ({ children }) => <th className="border-b border-ac-light-gray p-2">{children}</th>,
  td: ({ children }) => <td className="border-b border-ac-light-gray p-2 align-top">{children}</td>,
};

export function SkillDryRun({ input, request, onRequestChange, canRun, built = false, tools, onEdit }) {
  const id = useId();
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState(() => {
    const testMode = built && new URLSearchParams(window.location.hash.split('?')[1]).get('liveTest');
    return testMode === '1' ? 'live' : 'sample';
  });
  const [connected, setConnected] = useState(null);
  const [crmIds, setCrmIds] = useState('');
  const [liveRequest, setLiveRequest] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const controller = useRef(null);
  const live = mode === 'live';
  const recordIds = [...new Set(crmIds.trim().split(/[\s,]+/).filter(Boolean))];
  const validSelection = recordIds.length > 0 && recordIds.length <= 3
    && recordIds.every((value) => /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(value));
  const ready = canRun && (!live || (connected && validSelection && confirmed));
  const payload = live
    ? { stage: 'live-run', ...input, sampleRequest: liveRequest.trim(), recordIds, confirmed, tools }
    : { stage: 'preview', ...input, sampleRequest: request.trim() };
  const fingerprint = JSON.stringify(payload);
  const shown = result?.mode === mode ? result : null;
  const stale = shown && shown.fingerprint !== fingerprint;

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => setConfirmed(false), [input.skillInstructions]);
  useEffect(() => {
    if (!live) return;
    const abort = new AbortController();
    setConnected(null);
    fetch('/api/auth/session', { signal: abort.signal, cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((session) => setConnected(session?.liveConnected === true))
      .catch(() => { if (!abort.signal.aborted) setConnected(false); });
    return () => abort.abort();
  }, [live]);

  async function run() {
    if (!ready || controller.current) return;
    const pending = new AbortController();
    controller.current = pending;
    setBusy(true);
    setError('');
    try {
      const { markdown, recordCount } = await pluginBuilderRequest(payload, pending.signal);
      if (!markdown) throw new Error('The result was empty. Try running the test again.');
      setResult({ markdown, fingerprint, mode, recordCount });
    } catch (requestError) {
      if (!pending.signal.aborted) {
        if (live && requestError.status === 409) setConnected(false);
        setError(requestError.message || 'The run did not finish.');
      }
    } finally {
      controller.current = null;
      if (!pending.signal.aborted) setBusy(false);
    }
  }

  function connectUrl() {
    const [path, query] = window.location.hash.split('?');
    const params = new URLSearchParams(query);
    params.set('liveTest', '1');
    return '/api/auth/start?' + new URLSearchParams({ live: '1', returnTo: '/' + path + '?' + params });
  }

  return (
    <section className="min-w-0 rounded-xl border border-ac-light-gray bg-ac-warm-white p-4 sm:p-5" aria-labelledby={`${id}-heading`}>
      <h3 id={`${id}-heading`} className="flex items-center gap-2 font-display text-base font-bold text-ac-dark">
        <FlaskConical size={17} aria-hidden="true" className="text-ac-coral-dark" /> {built ? 'Try the generated skill' : 'Try a custom preview'}
      </h3>
      <p className="mt-1 text-sm leading-6 text-ac-dark-secondary">
        {built ? 'Review the output, revise the skill, and try it again before downloading.' : 'Generate a sample from your requirements using fictional data. Adjust your requirements or try a different request and run it again.'}
      </p>
      {built && (
        <fieldset className="mt-3 flex flex-wrap gap-3 text-sm text-ac-dark" disabled={busy}>
          <legend className="sr-only">Test data source</legend>
          {[['sample', 'Fictional example'], ['live', 'My Backstory data']].map(([value, label]) => (
            <label key={value} className="flex items-center gap-2">
              <input type="radio" name={id + '-mode'} checked={mode === value} onChange={() => { setMode(value); setError(''); setConfirmed(false); }} />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      {live && (
        <div className="mt-3 rounded-lg border border-ac-light-gray bg-white p-3 text-sm leading-6 text-ac-dark-secondary">
          <p>Test the generated instructions against up to three accounts or opportunities you can access. This test reads Backstory data and generates an example without running packaged scripts or publishing.</p>
          {connected === null && <p role="status" className="mt-2">Checking your Backstory connection…</p>}
          {connected === false && <a href={connectUrl()} className="mt-2 inline-block font-semibold text-ac-coral-dark underline">Connect Backstory for live tests</a>}
          {connected && (
            <>
              <label htmlFor={id + '-records'} className="mt-3 block font-semibold text-ac-dark">Account or opportunity CRM IDs</label>
              <input
                id={id + '-records'}
                type="text"
                autoComplete="off"
                spellCheck="false"
                maxLength={245}
                value={crmIds}
                onChange={(event) => { setCrmIds(event.target.value); setConfirmed(false); }}
                aria-describedby={id + '-records-help'}
                className="w-full rounded-lg border border-ac-light-gray bg-white px-3 py-2 text-ac-dark"
              />
              <p id={id + '-records-help'} className="mt-1 text-xs">Paste up to three CRM IDs, separated by spaces or commas.</p>
              <label className="mt-3 flex items-start gap-2 text-sm text-ac-dark">
                <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1" />
                <span>I authorize sending selected Backstory evidence, the skill instructions, and my test request to Anthropic to generate this result.</span>
              </label>
            </>
          )}
        </div>
      )}
      <label htmlFor={id} className="mt-3 block text-sm font-semibold text-ac-dark">{live ? 'Test request' : 'Sample request'} <span className="font-normal text-ac-dark-secondary">Optional</span></label>
      <textarea
        id={id}
        rows={2}
        maxLength={800}
        value={live ? liveRequest : request}
        onChange={(event) => {
          if (live) {
            setLiveRequest(event.target.value);
            setConfirmed(false);
          } else {
            onRequestChange(event.target.value);
          }
        }}
        placeholder="Which West region deals need attention this week?"
        className="mt-1.5 w-full rounded-lg border border-ac-light-gray bg-white px-3 py-2 text-sm leading-6 text-ac-dark"
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" variant="secondary" disabled={busy || !ready} onClick={run}>
          {busy && <Loader2 size={15} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
          {busy ? (live ? 'Running live test…' : 'Generating example…') : live ? (shown ? 'Rerun live test' : 'Run live test') : (shown ? 'Run preview again' : 'Run preview')}
        </Button>
        {built && <Button type="button" size="sm" variant="ghost" onClick={onEdit}>Edit skill</Button>}
        {!canRun && !built && <p className="text-xs text-ac-dark-secondary">Complete the outcome and choose a format to run a preview.</p>}
      </div>
      {busy && <p role="status" className="sr-only">{live ? 'Reading selected records and generating a live test.' : 'Generating a fictional example.'}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-ac-coral-dark">{error}</p>}
      {shown && (
        <div className="mt-4 overflow-hidden rounded-lg border border-ac-light-gray bg-white">
          <p role="status" className="border-b border-ac-light-gray bg-ac-cream px-4 py-2 text-xs font-semibold text-ac-dark">
            {stale ? 'Previous result · Run again to reflect your edits' : live ? `Live test complete · ${shown.recordCount} record${shown.recordCount === 1 ? '' : 's'} with Backstory evidence` : 'Preview complete · Fictional data'}
          </p>
          <div className="prose-ac break-words p-4">
            <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} disallowedElements={['a', 'img']} unwrapDisallowed components={markdownComponents}>{shown.markdown}</ReactMarkdown>
          </div>
        </div>
      )}
    </section>
  );
}
