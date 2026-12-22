import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, BarChart3, LineChart, Mail, MessagesSquare, ShieldAlert, Users } from 'lucide-react';
import { guides, roles, readRole, withRole } from '../data/setupGuides';

const cases = [
  {
    id: 'benchmark', topic: 'Rep benchmarking', icon: Users, role: 'CRO · Revenue operations',
    question: 'What do our top reps do differently?', tool: 'Backstory reporting + API',
    action: 'Compare top reps with peers in the same segment over the same period. Start with customer meetings per rep and the number of buyers engaged. Use the API if you need a custom report.',
    links: ['activities', 'api'],
  },
  {
    id: 'engagement', topic: 'Account engagement', icon: LineChart, role: 'Seller · Customer success',
    question: 'Is my customer going quiet?', tool: 'Engagement dashboards',
    action: 'Open an Engagement dashboard in Backstory. Check recent activity for the account against an earlier period of the same length. Look for a drop in replies or meetings before deciding whom to contact.',
    links: [],
  },
  {
    id: 'insights', topic: 'Pipeline risk', icon: ShieldAlert, role: 'Frontline sales manager',
    question: 'Which deals are at risk this quarter?', tool: 'Glass · SalesAI signals',
    action: 'In Glass, review opportunities closing this quarter. Check your team’s SalesAI risk signals and ask the rep what changed on each flagged deal. If you don’t see a risk signal, ask your admin which ones are enabled.',
    links: [],
  },
  {
    id: 'mcp', topic: 'Deal conversations', icon: MessagesSquare, role: 'Senior leader · Seller',
    question: 'Who’s involved and what are buyers saying?', tool: 'AI assistant via MCP',
    action: 'Connect your AI assistant to Backstory using the Model Context Protocol (MCP). Ask “Who participated in the Acme renewal over the last 30 days? What concerns remain open? Cite the meetings or emails.”',
    links: ['mcp', 'backstory-mcp'],
  },
  {
    id: 'activities', topic: 'Weekly activity', icon: BarChart3, role: 'Revenue operations',
    question: 'How do I track activity by team each week?', tool: 'Backstory API',
    action: 'Use the List activities endpoint to pull customer meetings for the past month. Group them by team and week in your reporting tool. Check one team’s totals before scheduling the report.',
    links: ['activities', 'api'],
  },
  {
    id: 'alert', topic: 'Email alerts', icon: Mail, role: 'Manager · Admin',
    question: 'How do I get an email when a deal goes quiet?', tool: 'API + MCP',
    action: 'Have a scheduled workflow check activity through the API. When a deal goes quiet, use MCP to retrieve recent deal context for a short summary. Send it through your email integration. Test with your own inbox first.',
    links: ['activities', 'mcp', 'email-setup'],
  },
];

const variants = {
  engagement: {
    manager: {
      action: 'Open an Engagement dashboard in Backstory. Compare recent replies and meetings with the previous period. Ask the account owner which buyer went quiet and agree on a follow-up.',
    },
    executive: {
      tool: 'MCP or API alerts',
      action: 'For a quick briefing, ask your connected AI assistant through MCP, “Which buyers have gone quiet on this account, and when did we last hear from them?” For ongoing monitoring, have Revenue Operations set up an API alert when activity drops below an agreed threshold.',
      links: ['mcp', 'activities', 'email-setup'],
    },
    cs: {
      action: 'Open an Engagement dashboard and compare recent customer replies and meetings with the previous period. Check whether the renewal sponsor is still involved before your next account review.',
    },
  },
  benchmark: {
    manager: { tool: 'Backstory reporting', action: 'Compare customer meetings and buyer participation for reps covering similar accounts in Backstory reporting. Pick one difference to discuss in your next coaching session.', links: [] },
    seller: { tool: 'Backstory reporting', action: 'Ask your manager to compare your recent customer meetings and buyer engagement with team benchmarks in Backstory reporting. Choose one habit to try this week.', links: [] },
  },
  activities: {
    manager: { tool: 'Engagement dashboards', action: 'Open an Engagement dashboard to review recent team activity. Compare meetings and replies with the prior week, then follow up with reps on changes that stand out.', links: [] },
    executive: { tool: 'Backstory reporting + API', action: 'Review weekly team trends in Backstory reporting. For a recurring custom breakdown, ask Revenue Operations to group activity by team and week using the API.' },
  },
  insights: {
    seller: { action: 'Open your deals closing this quarter in Glass. Check available SalesAI signals and confirm the next buyer action on each flagged opportunity.' },
  },
  mcp: {
    executive: { action: 'Use MCP to ask your connected AI assistant, “Who is making the decision on this deal? Which concerns still need executive attention? Cite the latest buyer conversations.”' },
  },
  alert: {
    executive: { action: 'Ask Revenue Operations to monitor key deals via the API, add a brief summary of recent buyer conversations through MCP, and email you only when a deal crosses your agreed inactivity threshold.' },
  },
};

function forRole(item, role) {
  if (!role) return item;
  return { ...item, ...variants[item.id]?.[role], role: roles[role] };
}

function RoleFilter() {
  const [params, setParams] = useSearchParams();
  function change(role) {
    const next = new URLSearchParams(params);
    if (role) next.set('role', role);
    else next.delete('role');
    setParams(next, { replace: true });
  }
  return (
    <label className="flex flex-wrap items-center gap-3 text-sm font-semibold text-ac-dark">
      I’m a…
      <select className="max-w-full rounded-xl border border-ac-light-gray bg-white px-3 py-2.5 text-sm font-medium focus:outline-ac-coral"
        value={readRole(params)} onChange={e => change(e.target.value)}>
        <option value="">All roles</option>
        {Object.entries(roles).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
  );
}

export function UseCases({ selected }) {
  const [params] = useSearchParams();
  const persona = readRole(params);
  return (
    <section aria-label="Use cases by role">
      {!selected && <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-ac-dark">Where do I find answers?</h2>
        <RoleFilter />
      </div>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cases.map(item => forRole(item, persona)).map(({ id, icon: Icon, role, topic, question, tool }) => (
          <Link key={id} to={withRole('/guides/insights?case=' + id, persona)} onClick={() => { if (selected === id) window.scrollTo({ top: 0, behavior: 'instant' }); }} aria-current={selected === id ? 'page' : undefined}
            className={'surface-card group flex flex-col gap-2 p-4 no-underline transition hover:border-ac-coral hover:shadow-cardhover ' + (selected === id ? 'border-ac-coral ring-1 ring-ac-coral' : '')}>
            <span className="flex items-center gap-2 text-xs font-medium text-ac-dark-secondary"><Icon size={16} className="text-ac-coral-dark" />{persona ? topic : role}</span>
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
  const role = readRole(params);
  const item = cases.find(item => item.id === params.get('case'));
  const selected = item && forRole(item, role);
  useEffect(() => {
    if (item) {
      panel.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [item]);
  return (
    <div className="container-page">
      <Link to={withRole('/guides', role)} className="text-sm font-semibold text-ac-coral-dark">← All setup guides</Link>
      <h1 className="mb-4 mt-5 text-2xl font-bold text-ac-dark">Where do I find answers in Backstory?</h1>
      <div className="mb-5"><RoleFilter /></div>
      {selected && (
        <section ref={panel} tabIndex={-1} aria-live="polite" aria-label="Recommended first step" className="outline-none mb-6 rounded-xl bg-ac-horizon-900 p-5 text-white sm:p-7">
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
