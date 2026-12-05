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

export function SkillDryRun({ input, request, onRequestChange, canRun, built = false }) {
  const id = useId();
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef(null);
  const payload = { stage: 'preview', ...input, sampleRequest: request.trim() };
  const fingerprint = JSON.stringify(payload);
  const stale = result && result.fingerprint !== fingerprint;

  useEffect(() => () => controller.current?.abort(), []);

  async function run() {
    if (!canRun || controller.current) return;
    const pending = new AbortController();
    controller.current = pending;
    setBusy(true);
    setError('');
    try {
      const { markdown } = await pluginBuilderRequest(payload, pending.signal);
      if (!markdown) throw new Error('The preview was empty. Try the sample run again.');
      setResult({ markdown, fingerprint });
    } catch (requestError) {
      if (!pending.signal.aborted) setError(requestError.message || 'The preview could not be generated.');
    } finally {
      controller.current = null;
      if (!pending.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="min-w-0 rounded-xl border border-ac-light-gray bg-ac-warm-white p-4 sm:p-5" aria-labelledby={`${id}-heading`}>
      <h3 id={`${id}-heading`} className="flex items-center gap-2 font-display text-base font-bold text-ac-dark">
        <FlaskConical size={17} aria-hidden="true" className="text-ac-coral-dark" /> {built ? 'Try the generated skill' : 'Try a custom preview'}
      </h3>
      <p className="mt-1 text-sm leading-6 text-ac-dark-secondary">
        {built ? 'Simulate the generated instructions with fictional data. Use “Change something” to revise the skill and try it again.' : 'Generate a sample from your requirements using fictional data. Adjust your requirements or try a different request and run it again.'}
      </p>
      <label htmlFor={id} className="mt-3 block text-sm font-semibold text-ac-dark">Sample request <span className="font-normal text-ac-dark-secondary">Optional</span></label>
      <textarea
        id={id}
        rows={2}
        maxLength={800}
        value={request}
        onChange={(event) => onRequestChange(event.target.value)}
        placeholder="Which West region deals need attention this week?"
        className="mt-1.5 w-full rounded-lg border border-ac-light-gray bg-white px-3 py-2 text-sm leading-6 text-ac-dark"
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" variant="secondary" disabled={busy || !canRun} onClick={run}>
          {busy && <Loader2 size={15} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
          {busy ? 'Generating example…' : result ? 'Run preview again' : 'Run preview'}
        </Button>
        {!canRun && !built && <p className="text-xs text-ac-dark-secondary">Complete the outcome and choose a format to run a preview.</p>}
      </div>
      {busy && <p role="status" className="sr-only">Generating a fictional example.</p>}
      {error && <p role="alert" className="mt-2 text-sm text-ac-coral-dark">{error}</p>}
      {result && (
        <div className="mt-4 overflow-hidden rounded-lg border border-ac-light-gray bg-white">
          <p role="status" className="border-b border-ac-light-gray bg-ac-cream px-4 py-2 text-xs font-semibold text-ac-dark">
            {stale ? 'Previous preview · Run again to reflect your edits' : 'Preview complete · Fictional data'}
          </p>
          <div className="prose-ac break-words p-4">
            <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} disallowedElements={['a', 'img']} unwrapDisallowed components={markdownComponents}>{result.markdown}</ReactMarkdown>
          </div>
        </div>
      )}
    </section>
  );
}
