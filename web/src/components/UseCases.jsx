import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, BarChart3, LineChart, Mail, MessagesSquare, ShieldAlert, Users } from 'lucide-react';
import { guides } from '../data/setupGuides';

const cases = [
  {
    id: 'benchmark', icon: Users, role: 'CRO · Revenue operations',
    question: 'What do our top reps do differently?', tool: 'Backstory reporting + API',
    action: 'Compare top reps with peers in the same segment over the same period. Start with customer meetings per rep and the number of buyers engaged. Use the API if you need a custom report.',
    links: ['activities', 'api'],
  },
  {
    id: 'engagement', icon: LineChart, role: 'Seller · Customer success',
    question: 'Is my customer going quiet?', tool: 'Engagement dashboards',
    action: 'Open an Engagement dashboard in Backstory. Check recent activity for the account against an earlier period of the same length. Look for a drop in replies or meetings before deciding whom to contact.',
    links: [],
  },
  {
    id: 'insights', icon: ShieldAlert, role: 'Frontline sales manager',
    question: 'Which deals are at risk this quarter?', tool: 'Glass · SalesAI signals',
    action: 'In Glass, review opportunities closing this quarter. Check your team’s SalesAI risk signals and ask the rep what changed on each flagged deal. If you don’t see a risk signal, ask your admin which ones are enabled.',
    links: [],
  },
  {
    id: 'mcp', icon: MessagesSquare, role: 'Senior leader · Seller',
    question: 'Who’s involved and what are buyers saying?', tool: 'AI assistant via MCP',
    action: 'Connect your AI assistant to Backstory using the Model Context Protocol (MCP). Ask “Who participated in the Acme renewal over the last 30 days? What concerns remain open? Cite the meetings or emails.”',
    links: ['mcp', 'backstory-mcp'],
  },
  {
    id: 'activities', icon: BarChart3, role: 'Revenue operations',
    question: 'How do I track activity by team each week?', tool: 'Backstory API',
    action: 'Use the List activities endpoint to pull customer meetings for the past month. Group them by team and week in your reporting tool. Check one team’s totals before scheduling the report.',
    links: ['activities', 'api'],
  },
  {
    id: 'alert', icon: Mail, role: 'Manager · Admin',
    question: 'How do I get an email when a deal goes quiet?', tool: 'API + MCP',
    action: 'Have a scheduled workflow check activity through the API. When a deal goes quiet, use MCP to retrieve recent deal context for a short summary. Send it through your email integration. Test with your own inbox first.',
    links: ['activities', 'mcp', 'email-setup'],
  },
];

export function UseCases({ selected }) {
  return (
    <section aria-label="Use cases by role">
      {!selected && <h2 className="mb-4 mt-8 text-xl font-bold text-ac-dark">Where do I find answers?</h2>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cases.map(({ id, icon: Icon, role, question, tool }) => (
          <Link key={id} to={'/guides/insights?case=' + id} onClick={() => { if (selected === id) window.scrollTo({ top: 0, behavior: 'instant' }); }} aria-current={selected === id ? 'page' : undefined}
            className={'surface-card group flex flex-col gap-2 p-4 no-underline transition hover:border-ac-coral hover:shadow-cardhover ' + (selected === id ? 'border-ac-coral ring-1 ring-ac-coral' : '')}>
            <span className="flex items-center gap-2 text-xs font-medium text-ac-dark-secondary"><Icon size={16} className="text-ac-coral-dark" />{role}</span>
            <span className="flex-1 text-base font-bold leading-snug text-ac-dark">{question}</span>
            <span className="flex items-center justify-between gap-2 rounded-lg bg-ac-horizon-50 px-3 py-2 text-sm font-semibold text-ac-coral-dark">
              {tool}<ArrowRight size={16} className="shrink-0 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function InsightGuide() {
  const [params] = useSearchParams();
  const panel = useRef(null);
  const selected = cases.find(item => item.id === params.get('case'));
  useEffect(() => {
    if (selected) {
      panel.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [selected]);
  return (
    <div className="container-page">
      <Link to="/guides" className="text-sm font-semibold text-ac-coral-dark">← All setup guides</Link>
      <h1 className="mb-4 mt-5 text-2xl font-bold text-ac-dark">Where do I find answers in Backstory?</h1>
      {selected && (
        <section ref={panel} tabIndex={-1} aria-label="Recommended first step" className="outline-none mb-6 rounded-xl bg-ac-horizon-900 p-5 text-white sm:p-7">
          <div className="text-sm text-white/80">{selected.role} · {selected.question}</div>
          <h2 className="mt-2 text-xl font-bold">{selected.tool}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6">{selected.action}</p>
          {selected.links.length > 0 && <div className="mt-4 flex flex-wrap gap-3">
            {selected.links.map(id => {
              const guide = guides.find(g => g.id === id);
              return <Link key={id} to={guide.to} className="rounded-lg bg-white px-3 py-2 text-sm font-semibold text-ac-coral-dark no-underline">{guide.title} →</Link>;
            })}
          </div>}
        </section>
      )}
      <UseCases selected={selected?.id || 'overview'} />
    </div>
  );
}
