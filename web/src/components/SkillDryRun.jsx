import { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { FlaskConical, Loader2, Maximize2, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { pluginBuilderRequest } from '../lib/assistant';
import briefTemplate from '../plugin-kit/brief/brief-template.html?raw';
import { Button } from './ui/Button';
import { SkillDelivery } from './SkillDelivery';

const markdownComponents = {
  table: ({ children }) => <div className="overflow-x-auto"><table className="w-full text-left">{children}</table></div>,
  th: ({ children }) => <th className="border-b border-ac-light-gray p-2">{children}</th>,
  td: ({ children }) => <td className="border-b border-ac-light-gray p-2 align-top">{children}</td>,
};

function RenderedBrief({ brief, fullScreen = false }) {
  const document = useMemo(() => {
    const nonce = crypto.randomUUID();
    const policy = `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'`;
    const payload = JSON.stringify(brief).replace(/</g, '\\u003c');
    return briefTemplate
      .replace(/<link\b[^>]*>\s*/g, '')
      .replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${policy}">`)
      .replace('<script>', `<script nonce="${nonce}">`)
      .replace('/*__DATA__*/null', () => payload);
  }, [brief]);
  return <iframe title="Rendered skill brief" sandbox="allow-scripts" srcDoc={document} className={fullScreen ? 'h-full w-full' : 'h-[40rem] w-full border-b border-ac-light-gray'} />;
}

function FullScreenPreview({ label, resultLabel, children }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button type="button" size="sm" variant="secondary" aria-label={`Open ${label.toLowerCase()} full screen`}>
          <Maximize2 size={14} aria-hidden="true" /> Full screen
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-ac-dark/50" />
        <Dialog.Content className="fixed inset-0 z-[91] flex h-[100dvh] flex-col overflow-hidden bg-ac-warm-white">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-ac-light-gray bg-white px-4 py-3 sm:px-7">
            <div className="min-w-0">
              <Dialog.Title className="text-base font-bold text-ac-dark">{label}</Dialog.Title>
              <Dialog.Description className="text-xs text-ac-dark-secondary">{resultLabel}</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button type="button" size="sm" variant="secondary" className="shrink-0"><X size={16} aria-hidden="true" /> Close</Button>
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function SkillDryRun({ input, request, onRequestChange, canRun, built = false, tools, onEdit, title }) {
  const id = useId();
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState(() => {
    const testMode = built && new URLSearchParams(window.location.hash.split('?')[1]).get('liveTest');
    return testMode === '1' ? 'live' : built ? 'demo' : 'sample';
  });
  const [demoAvailable, setDemoAvailable] = useState(null);
  const [connected, setConnected] = useState(null);
  const [crmIds, setCrmIds] = useState('');
  const [liveRequest, setLiveRequest] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const controller = useRef(null);
  const live = mode === 'live';
  const demo = mode === 'demo';
  const recordIds = [...new Set(crmIds.trim().split(/[\s,]+/).filter(Boolean))];
  const validSelection = recordIds.length > 0 && recordIds.length <= 3
    && recordIds.every((value) => /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(value));
  const ready = canRun && (demo ? demoAvailable : !live || (connected && validSelection && confirmed));
  const payload = live
    ? { stage: 'live-run', ...input, sampleRequest: liveRequest.trim(), recordIds, confirmed, tools }
    : demo ? { stage: 'demo-run', ...input, sampleRequest: request.trim(), tools }
      : { stage: 'preview', ...input, files: undefined, sampleRequest: request.trim() };
  const fingerprint = JSON.stringify(payload);
  const shown = result?.mode === mode ? result : null;
  const stale = shown && shown.fingerprint !== fingerprint;

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => setConfirmed(false), [input.skillInstructions]);
  useEffect(() => {
    if (!demo) return;
    const abort = new AbortController();
    fetch('/api/plugin-builder', { signal: abort.signal, cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((status) => { if (!abort.signal.aborted) setDemoAvailable(status?.demoAvailable === true); })
      .catch(() => { if (!abort.signal.aborted) setDemoAvailable(false); });
    return () => abort.abort();
  }, [demo]);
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
      const { markdown, brief, recordCount, requestedRecordCount, execution, omittedTools } = await pluginBuilderRequest(payload, pending.signal);
      if (!markdown) throw new Error('The result was empty. Try running the test again.');
      setResult({ markdown, brief, fingerprint, mode, recordCount, requestedRecordCount, execution, omittedTools });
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

  const recordLabel = shown ? `${shown.recordCount} Backstory record${shown.recordCount === 1 ? '' : 's'}` : '';
  const incomplete = shown?.execution?.pendingScripts.length > 0 || shown?.omittedTools?.length > 0
    || shown?.recordCount < shown?.requestedRecordCount || (input.format === 'brief' && shown?.execution && !shown.brief);
  const resultLabel = stale ? 'Previous result · Rerun to apply your edits'
    : demo || live ? `${incomplete ? 'Partial run' : 'Run complete'} · ${recordLabel}` : 'Preview complete · Fictional data';
  const action = demo || live ? (shown ? 'Rerun skill' : 'Run skill') : (shown ? 'Run preview again' : 'Run preview');

  return (
    <section className="min-w-0 rounded-xl border border-ac-light-gray bg-ac-warm-white p-4 sm:p-5" aria-labelledby={`${id}-heading`}>
      <h3 id={`${id}-heading`} className="flex items-center gap-2 font-display text-base font-bold text-ac-dark">
        <FlaskConical size={17} aria-hidden="true" className="text-ac-coral-dark" /> {built ? 'Run and review output' : 'Try a custom preview'}
      </h3>
      <p className="mt-1 text-sm leading-6 text-ac-dark-secondary">
        {built ? 'Review the output, revise the skill, and try it again before downloading.' : 'Generate a sample from your requirements using fictional data. Adjust your requirements or try a different request and run it again.'}
      </p>
      {built && (
        <fieldset className="mt-3 flex flex-wrap gap-3 text-sm text-ac-dark" disabled={busy}>
          <legend className="sr-only">Test data source</legend>
          {[['demo', 'Backstory demo'], ['live', 'My Backstory data'], ['sample', 'Fictional example']].map(([value, label]) => (
            <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-ac-light-gray bg-white px-3 py-2 has-[:checked]:border-ac-coral has-[:checked]:bg-ac-coral/10">
              <input type="radio" name={id + '-mode'} checked={mode === value} onChange={() => { setMode(value); setError(''); setConfirmed(false); }} />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      {demo && (
        <p className="mt-3 text-sm leading-6 text-ac-dark-secondary" role={demoAvailable === null ? 'status' : undefined}>
          {demoAvailable === null ? 'Checking the demo connection…' : demoAvailable
            ? 'Claude runs the skill on the same approved Backstory demo records each time.'
            : 'The Backstory demo connection is awaiting setup. You can still use your own Backstory records or a fictional example.'}
        </p>
      )}
      {live && (
        <div className="mt-3 rounded-lg border border-ac-light-gray bg-white p-3 text-sm leading-6 text-ac-dark-secondary">
          <p>Run the skill in Claude’s sandbox on up to three accounts or opportunities you can access. Runs are read-only.</p>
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
                <span>I authorize sending selected Backstory evidence, skill files, and my test request to Anthropic to run this skill.</span>
              </label>
            </>
          )}
        </div>
      )}
      <label htmlFor={id} className="mt-3 block text-sm font-semibold text-ac-dark">{live || demo ? 'Test request' : 'Sample request'} <span className="font-normal text-ac-dark-secondary">Optional</span></label>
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
        className="mt-1.5 w-full resize-none rounded-lg border border-ac-light-gray bg-white px-3 py-2 text-sm leading-6 text-ac-dark"
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" variant={built ? 'primary' : 'secondary'} disabled={busy || !ready} onClick={run}>
          {busy && <Loader2 size={15} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
          {busy ? (live || demo ? 'Running skill…' : 'Generating example…') : action}
        </Button>
        {built && <Button type="button" size="sm" variant="ghost" onClick={onEdit}>Edit skill</Button>}
        {!canRun && !built && <p className="text-xs text-ac-dark-secondary">Complete the outcome and choose a format to run a preview.</p>}
      </div>
      {busy && <p role="status" className="sr-only">{live || demo ? 'Reading Backstory records and running the skill in Claude.' : 'Generating a fictional example.'}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-ac-coral-dark">{error}</p>}
      {shown && (
        <div className="mt-4 overflow-hidden rounded-lg border border-ac-light-gray bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ac-light-gray bg-ac-cream px-4 py-2">
            <p role="status" className="text-xs font-semibold text-ac-dark">{resultLabel}</p>
            {built && (
              <FullScreenPreview label="Delivery preview" resultLabel={resultLabel}>
                <div className="mx-auto w-full max-w-6xl sm:p-5">
                  <SkillDelivery markdown={shown.markdown} title={title} fallbackTitle={title} />
                </div>
              </FullScreenPreview>
            )}
          </div>
          {built ? <SkillDelivery markdown={shown.markdown} title={title} fallbackTitle={title} /> : (
            <div className="prose-ac break-words p-4">
              <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} disallowedElements={['a', 'img']} unwrapDisallowed components={markdownComponents}>{shown.markdown}</ReactMarkdown>
            </div>
          )}
          {shown.brief && (
            <details className="border-t border-ac-light-gray">
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ac-dark">Open the packaged brief</summary>
              <div className="flex justify-end px-4 pb-3">
                <FullScreenPreview label="Packaged brief" resultLabel={resultLabel}>
                  <RenderedBrief brief={shown.brief} fullScreen />
                </FullScreenPreview>
              </div>
              <RenderedBrief brief={shown.brief} />
            </details>
          )}
          {shown.execution && (
            <details className="border-t border-ac-light-gray px-4 py-3 text-sm text-ac-dark-secondary">
              <summary className="cursor-pointer font-semibold text-ac-dark">Run details</summary>
              <p className="mt-2">Claude opened the generated skill in its sandbox.</p>
              {!!shown.execution.executedScripts.length && <p>Scripts that ran successfully: {shown.execution.executedScripts.join(', ')}</p>}
              {!!shown.execution.pendingScripts.length && <p>Scripts without a confirmed run: {shown.execution.pendingScripts.join(', ')}</p>}
              {!!shown.omittedTools?.length && <p>Backstory tools without usable evidence in this run: {shown.omittedTools.join(', ')}</p>}
              {shown.recordCount < shown.requestedRecordCount && <p>Backstory supplied evidence for {shown.recordCount} of {shown.requestedRecordCount} records.</p>}
              {input.format === 'brief' && !shown.brief && <p>Claude returned a written result. The rendered brief was unavailable for this run.</p>}
            </details>
          )}
        </div>
      )}
    </section>
  );
}
