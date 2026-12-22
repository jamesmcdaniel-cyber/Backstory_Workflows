import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { SectionHero } from '../components/SectionHero';
import { Button } from '../components/ui/Button';
import { guides, goals, roles, filterGuides, readRole, withRole } from '../data/setupGuides';

const initial = { role: '', goal: '', type: '', detail: '' };
const types = Object.fromEntries(guides.map(g => [g.type, g.type]));
const field = 'mt-1.5 block w-full rounded-xl border border-ac-light-gray bg-white px-3 py-3 text-sm font-normal text-ac-dark focus:outline-ac-coral';

function Filter({ label, all, options, value, change }) {
  return <label className="text-sm font-semibold text-ac-dark">{label}
    <select className={field} value={value} onChange={e => change(e.target.value)}>
      <option value="">{all}</option>
      {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  </label>;
}

function Resource({ guide, reason, rank, role }) {
  return (
    <Link to={guide.to.startsWith('/guides/insights') && !(guide.id === 'engagement' && role === 'executive') ? withRole(guide.to, role) : guide.to} className={'surface-card flex flex-col gap-2 p-5 no-underline transition hover:border-ac-coral hover:shadow-cardhover ' + (reason ? 'border-ac-coral bg-ac-horizon-50' : '')}>
      <span className="font-mono text-xs uppercase tracking-wider text-ac-coral-dark">
        {reason && (rank === 0 ? 'Start here · ' : 'Next · ')}{guide.type}
      </span>
      <h3 className="text-base font-bold text-ac-dark">{guide.title}</h3>
      <p className="mb-2 flex-1 text-sm leading-6 text-ac-dark-secondary">{reason || guide.description}</p>
      <span className="flex items-center gap-2 text-sm font-semibold text-ac-coral-dark">Open resource <ArrowRight size={15} /></span>
    </Link>
  );
}

export function SetupGuides() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(() => ({ ...initial, role: readRole(params) }));
  const [matches, setMatches] = useState([]);
  const [status, setStatus] = useState('');
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  function update(patch) {
    request.current?.abort();
    setMatches([]);
    setStatus('');
    if ('role' in patch) setParams(patch.role ? { role: patch.role } : {}, { replace: true });
    setQuery({ ...query, ...patch });
  }

  async function recommend(event) {
    event.preventDefault();
    const controller = new AbortController();
    request.current = controller;
    setMatches([]);
    setStatus('loading');
    try {
      const response = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ surface: 'guides', ...query }), signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const { matches } = await response.json();
      if (controller.signal.aborted) return;
      setMatches(matches.map(m => ({ ...m, guide: guides.find(g => g.id === m.id) })).filter(m => m.guide));
      setStatus('done');
    } catch {
      if (!controller.signal.aborted) setStatus('error');
    }
  }

  const filtered = filterGuides(query).filter(g => !matches.some(m => m.id === g.id));
  return (
    <div className="container-page">
      <SectionHero eyebrow="Setup Guides" title="What do you want to accomplish?"
        subtitle="Filter the library by role and goal, or describe your task and let AI recommend where to start."
        image="meeting-bg-02.jpg">
        <Link className="mt-4 inline-block text-sm font-semibold text-white underline underline-offset-4" to={withRole('/guides/insights', query.role)}>See where to go by role and use case →</Link>
      </SectionHero>
      <form className="surface-card p-5 sm:p-6" onSubmit={recommend}>
        <div className="grid gap-4 md:grid-cols-3">
          <Filter label="My role" all="All roles" options={roles} value={query.role} change={role => update({ role })} />
          <Filter label="My goal" all="All goals" options={goals} value={query.goal} change={goal => update({ goal })} />
          <Filter label="Resource type" all="All resources" options={types} value={query.type} change={type => update({ type })} />
        </div>
        <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-end">
          <label className="flex-1 text-sm font-semibold text-ac-dark">Describe your task <span className="font-normal text-ac-dark-secondary">(optional)</span>
            <input className={field} maxLength={500} placeholder="I want a weekly report of customer meetings by team" value={query.detail} onChange={e => update({ detail: e.target.value })} />
          </label>
          <Button className="min-h-[46px]" disabled={status === 'loading' || !(query.role || query.goal || query.detail.trim())}>
            <Sparkles size={17} />{status === 'loading' ? 'Finding resources…' : 'Get AI recommendations'}
          </Button>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 text-xs text-ac-dark-secondary">
          <span>Choose a role or goal, or describe your task. Leave out customer details and credentials.</span>
          <button type="button" className="shrink-0 font-semibold text-ac-coral-dark underline" onClick={() => update(initial)}>Reset filters</button>
        </div>
      </form>
      <div aria-live="polite">
        {status === 'error' && <p className="mt-5 text-sm">AI recommendations are unavailable. Browse the filtered resources below or try again.</p>}
        {status === 'done' && !matches.length && <p className="mt-5 text-sm">AI found no direct match. Try another resource type or describe the outcome in more detail.</p>}
        {matches.length > 0 && <section>
          <h2 className="mb-4 mt-7 text-xl font-bold">AI recommendations</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {matches.map((m, i) => <Resource role={query.role} key={m.id} guide={m.guide} reason={m.reason} rank={i} />)}
          </div>
        </section>}
        {filtered.length > 0 ? <section>
          <h2 className="mb-4 mt-7 text-xl font-bold">{matches.length ? 'More resources' : 'Setup resources'} ({filtered.length})</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map(g => <Resource role={query.role} key={g.id} guide={g} />)}
          </div>
        </section> : !matches.length && <p className="mt-5">No resources match all three filters. Clear a filter or ask AI for a suggestion.</p>}
      </div>
    </div>
  );
}
