import { Eye, MessageSquareText, LayoutDashboard, ListOrdered, TableProperties } from 'lucide-react';
import { outputFormat } from '../lib/skillIntake';

const MOCK_ITEMS = [
  { name: 'Northstar Health', owner: 'A. Rivera', level: 'High', reason: 'No customer meeting in 31 days' },
  { name: 'Juniper Labs', owner: 'M. Chen', level: 'Medium', reason: 'Decision-maker engagement is unclear' },
  { name: 'Bluebird Systems', owner: 'S. Patel', level: 'Low', reason: 'Recent two-way activity and a dated next step' },
];

const badge = {
  High: 'bg-ac-coral/12 text-ac-coral-dark',
  Medium: 'bg-ac-warning/15 text-ac-warning',
  Low: 'bg-ac-success/10 text-ac-success',
};

function PreviewHeader({ icon: Icon, title, audience }) {
  return (
    <div className="flex items-start border-b border-ac-light-gray px-4 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ac-coral/12 text-ac-coral-dark"><Icon size={16} aria-hidden="true" /></span>
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold text-ac-dark">{title}</p>
          <p className="text-[12.5px] text-ac-med-gray">Prepared for {audience || 'the intended reader'}</p>
        </div>
      </div>
    </div>
  );
}

function ChatPreview({ audience, title }) {
  return (
    <div>
      <PreviewHeader icon={MessageSquareText} title={title} audience={audience} />
      <div className="space-y-3 p-4 text-[13.5px] leading-6 text-ac-dark-secondary">
        <p><strong className="text-ac-dark">Northstar Health needs attention first.</strong> Customer engagement has been quiet for 31 days and the next step has no date.</p>
        <div className="rounded-lg bg-ac-cream p-3">
          <p className="font-medium text-ac-dark">Recommended next step</p>
          <p>Ask the account owner to confirm the buyer meeting and name a dated next step by Friday.</p>
        </div>
        <p className="text-[12.5px] text-ac-med-gray">Evidence: fictional meeting and CRM activity for this preview.</p>
      </div>
    </div>
  );
}

function BriefPreview({ audience, title }) {
  return (
    <div>
      <PreviewHeader icon={LayoutDashboard} title={title} audience={audience} />
      <div className="p-4">
        <div className="grid grid-cols-3 gap-2">
          {[['3', 'Reviewed'], ['1', 'High risk'], ['2', 'Actions due']].map(([value, label]) => (
            <div key={label} className="rounded-lg bg-ac-cream p-2.5"><p className="font-display text-[19px] font-bold text-ac-dark">{value}</p><p className="text-[11.5px] text-ac-med-gray">{label}</p></div>
          ))}
        </div>
        <div className="mt-3 rounded-lg border border-ac-light-gray p-3">
          <div className="flex items-center justify-between gap-2"><p className="font-semibold text-ac-dark">Northstar Health</p><span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${badge.High}`}>High</span></div>
          <p className="mt-1 text-[13px] leading-5 text-ac-dark-secondary">Engagement has gone quiet and the next buyer meeting is not confirmed.</p>
          <p className="mt-2 text-[12px] text-ac-med-gray">Action · Owner confirms a dated meeting by Friday</p>
        </div>
      </div>
    </div>
  );
}

function RankedPreview({ audience, title }) {
  return (
    <div>
      <PreviewHeader icon={ListOrdered} title={title} audience={audience} />
      <ol className="divide-y divide-ac-light-gray px-4">
        {MOCK_ITEMS.map((item, index) => (
          <li key={item.name} className="flex gap-3 py-3">
            <span className="font-mono text-[12px] font-bold text-ac-med-gray">{index + 1}</span>
            <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className="truncate text-[13.5px] font-semibold text-ac-dark">{item.name}</p><span className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-medium ${badge[item.level]}`}>{item.level}</span></div><p className="mt-0.5 text-[12.5px] leading-5 text-ac-dark-secondary">{item.reason}</p></div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function TablePreview({ audience, title }) {
  return (
    <div>
      <PreviewHeader icon={TableProperties} title={title} audience={audience} />
      <div className="p-3 sm:p-4">
        <table className="w-full border-collapse text-left text-xs">
          <thead><tr className="border-b border-ac-light-gray font-mono text-[10.5px] uppercase tracking-[0.08em] text-ac-med-gray"><th className="pb-2 font-medium">Account</th><th className="pb-2 font-medium">Owner</th><th className="pb-2 font-medium">Status</th><th className="pb-2 font-medium">Why</th></tr></thead>
          <tbody>{MOCK_ITEMS.map((item) => <tr key={item.name} className="border-b border-ac-light-gray last:border-0"><td className="py-2.5 pr-3 font-medium text-ac-dark">{item.name}</td><td className="py-2.5 pr-3 text-ac-dark-secondary">{item.owner}</td><td className="py-2.5 pr-3"><span className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-medium ${badge[item.level]}`}>{item.level}</span></td><td className="py-2.5 text-ac-dark-secondary">{item.reason}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

export function SkillOutputPreview({ format, audience, goal }) {
  const selected = outputFormat(format);
  const outcome = String(goal || '').trim().split(/[.!?\n]/)[0];
  const title = outcome.length > 64 ? `${outcome.slice(0, 61).replace(/\s+\S*$/, '')}…` : outcome || 'Your skill output';
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-ac-light-gray bg-white" aria-label="Delivery preview">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-ac-light-gray bg-ac-warm-white px-4 py-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ac-dark">
          <Eye size={16} aria-hidden="true" className="text-ac-coral-dark" /> Delivery preview
        </h3>
        <span className="text-xs text-ac-dark-secondary">Fictional data</span>
      </div>
      {!selected && (
        <div className="p-4">
          <div className="space-y-2 rounded-lg border border-dashed border-ac-light-gray p-3" aria-hidden="true">
            <div className="h-2 w-1/3 rounded-full bg-ac-coral/15" />
            <div className="h-2 w-4/5 rounded-full bg-ac-cream" />
            <div className="h-2 w-3/5 rounded-full bg-ac-cream" />
          </div>
          <p className="mt-3 text-sm leading-6 text-ac-dark-secondary">Choose a format to see a sample.</p>
        </div>
      )}
      {selected?.value === 'chat' && <ChatPreview audience={audience} title={title} />}
      {selected?.value === 'brief' && <BriefPreview audience={audience} title={title} />}
      {selected?.value === 'ranked' && <RankedPreview audience={audience} title={title} />}
      {selected?.value === 'table' && <TablePreview audience={audience} title={title} />}
    </section>
  );
}
