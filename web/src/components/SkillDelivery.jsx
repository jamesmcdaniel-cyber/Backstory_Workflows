import { AlertCircle, ArrowRightCircle, ListChecks, MessageSquareText, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { assetUrl } from '../lib/cn';

const RECENCY = [
  { upTo: 7, label: 'Last 7 days', color: '#407d90' },
  { upTo: 14, label: 'Last 14 days', color: '#ac819b' },
  { upTo: 30, label: 'Last 30 days', color: '#a98a43' },
  { upTo: Infinity, label: '30+ days', color: '#b95832' },
];
const DATED_POINT = /^\[(\d{4}-\d{2}-\d{2})\]\s*/;
const DAY = 86400000;

function DeliveryPoint({ children }) {
  const first = Array.isArray(children) ? children[0] : children;
  const date = typeof first === 'string' ? first.match(DATED_POINT) : null;
  const age = date ? Math.max(0, Math.floor((Date.now() - Date.parse(date[1])) / DAY)) : NaN;
  const bucket = RECENCY.find(({ upTo }) => age <= upTo);
  const content = date ? [first.slice(date[0].length), ...(Array.isArray(children) ? children.slice(1) : [])] : children;
  return (
    <li className="relative pl-4">
      <span aria-hidden="true" data-activity-dot className="absolute left-0 top-[0.58rem] size-2 rounded-full ring-2 ring-white" style={{ backgroundColor: bucket?.color || '#747785' }} />
      {content}{bucket && <time dateTime={date[1]} className="ml-2 whitespace-nowrap text-xs text-ac-med-gray">{date[1]}</time>}
    </li>
  );
}

function SectionHeading({ children }) {
  const name = typeof children === 'string' ? children : '';
  const Icon = /risk|challenge|blocker/i.test(name) ? AlertCircle
    : /next step|action|recommend/i.test(name) ? ArrowRightCircle
      : /topic|finding/i.test(name) ? MessageSquareText : ListChecks;
  return <h5 className="mb-4 mt-10 flex items-center gap-2 text-lg font-bold first:mt-0"><Icon size={17} aria-hidden="true" className="shrink-0" />{children}</h5>;
}

const components = {
  h1: SectionHeading,
  h2: SectionHeading,
  h3: SectionHeading,
  h4: ({ children }) => <h6 className="mb-2 mt-5 font-bold">{children}</h6>,
  ul: ({ children }) => <ul className="my-3 list-none space-y-4 pl-1">{children}</ul>,
  ol: ({ children, start }) => <ol start={start} className="my-3 list-decimal space-y-4 pl-6 [&>li]:pl-1 [&>li>[data-activity-dot]]:hidden">{children}</ol>,
  li: DeliveryPoint,
  p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
  table: ({ children }) => <div className="my-4 overflow-x-auto"><table className="w-full border-collapse text-left text-sm">{children}</table></div>,
  th: ({ children }) => <th className="border-b border-ac-light-gray bg-ac-cream p-2 font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b border-ac-light-gray p-2 align-top">{children}</td>,
};

export function SkillDelivery({ markdown, title, fallbackTitle }) {
  const document = markdown.trim();
  const header = document.match(/^#\s+([^\n]+)\n*/);
  let body = header ? document.slice(header[0].length) : document;
  const meta = body.match(/^Activity through:\s*(\d{4}-\d{2}-\d{2})[ \t]*\n*/i);
  if (meta) body = body.slice(meta[0].length);
  const hasRecency = /^\s*[-*+]\s+\[\d{4}-\d{2}-\d{2}\]/m.test(body);
  const record = header?.[1]?.replace(/^[*_]+|[*_]+$/g, '') || fallbackTitle || 'Skill output';
  const cutoff = meta ? new Date(meta[1] + 'T12:00:00Z') : null;

  return (
    <article className="break-words bg-white p-4 text-ac-dark sm:p-7">
      <div className="border-b border-ac-light-gray pb-4">
        <img src={assetUrl('assets/backstory-logo-lockup.png')} alt="Backstory" className="h-6 w-auto object-contain" />
      </div>
      <h4 className="mt-5 text-2xl font-bold leading-tight">{record}</h4>
      <div className="mb-5 mt-6">
        {title && title.toLowerCase() !== record.toLowerCase() && (
          <p className="flex items-center gap-1.5 text-lg font-bold"><Sparkles size={16} className="text-ac-coral-dark" aria-hidden="true" />{title}</p>
        )}
        {cutoff && !Number.isNaN(cutoff.valueOf()) && (
          <p className="mt-1 text-sm text-ac-dark-secondary">Includes activities through <time dateTime={meta[1]} className="font-semibold">{cutoff.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</time></p>
        )}
        {hasRecency && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-semibold text-ac-dark-secondary">Activity recency</p>
            <ul className="flex flex-wrap gap-1.5 text-xs text-ac-dark-secondary">
              {RECENCY.map(({ label, color }) => <li key={label} className="flex items-center gap-1.5 rounded-sm bg-ac-cream px-2 py-1"><span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: color }} />{label}</li>)}
            </ul>
          </div>
        )}
      </div>
      <div className="rounded-md border border-ac-light-gray px-4 py-5 text-[14px] leading-6 text-ac-dark sm:px-5 sm:py-6">
        <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} disallowedElements={['a', 'img']} unwrapDisallowed components={components}>{body}</ReactMarkdown>
      </div>
    </article>
  );
}
