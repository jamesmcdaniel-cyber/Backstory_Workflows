import { Eye, MessageSquareText, LayoutDashboard, ListOrdered, TableProperties } from 'lucide-react';
import { outputFormat } from '../lib/skillIntake';

const MOCK_ITEMS = [
  { name: 'Northstar Health', owner: 'A. Rivera', level: 'High', reason: 'Renewal is due Dec 22. The Nov 4 customer meeting ended without a dated buyer commitment.', action: 'Confirm the buyer meeting and add a dated next step by Dec 8.' },
  { name: 'Juniper Labs', owner: 'M. Chen', level: 'Medium', reason: 'The Dec 2 project review identified a budget question. The decision-maker did not attend.', action: 'Ask the champion to confirm the budget owner by Dec 10.' },
  { name: 'Bluebird Systems', owner: 'S. Patel', level: 'Low', reason: 'The Dec 3 customer check-in confirmed the Dec 11 implementation review.', action: 'Keep the Dec 11 review and confirm the agenda with the sponsor.' },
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
        <p><strong className="text-ac-dark">Evidence:</strong> {MOCK_ITEMS[0].reason} The owner recorded no follow-up date in the CRM.</p>
        <div className="rounded-lg bg-ac-cream p-3">
          <p className="font-medium text-ac-dark">Recommended next step</p>
          <p>{MOCK_ITEMS[0].owner} · {MOCK_ITEMS[0].action}</p>
        </div>
        <p>Open question: has procurement confirmed its timeline?</p>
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
        <p className="my-3 text-sm leading-5 text-ac-dark-secondary">Prioritize Northstar this week. Resolve the budget ownership gap at Juniper before the next review.</p>
        <div className="divide-y divide-ac-light-gray rounded-lg border border-ac-light-gray">
          {MOCK_ITEMS.slice(0, 2).map((item) => (
            <div key={item.name} className="p-3 text-xs leading-5 text-ac-dark-secondary">
              <p className="text-sm font-semibold text-ac-dark">{item.name} · {item.level} risk</p>
              <p className="mt-1">{item.reason}</p>
              <p className="mt-1"><strong>{item.owner}</strong> · {item.action}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RankedPreview({ audience, title }) {
  return (
    <div>
      <PreviewHeader icon={ListOrdered} title={title} audience={audience} />
      <p className="border-b border-ac-light-gray px-4 py-3 text-xs leading-5 text-ac-dark-secondary">3 accounts reviewed · Ranked by risk and urgency</p>
      <ol className="divide-y divide-ac-light-gray px-4">
        {MOCK_ITEMS.map((item, index) => (
          <li key={item.name} className="flex gap-3 py-3">
            <span className="font-mono text-[12px] font-bold text-ac-med-gray">{index + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-ac-dark">{item.name}</p>
                <span className={`rounded-md px-1.5 py-0.5 text-xs font-medium ${badge[item.level]}`}>{item.level}</span>
              </div>
              <p className="mt-1 text-xs leading-5 text-ac-dark-secondary">{item.reason}</p>
              <p className="mt-1 text-xs leading-5 text-ac-dark-secondary"><strong>{item.owner}</strong> · {item.action}</p>
            </div>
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
          <thead><tr className="border-b border-ac-light-gray text-ac-dark-secondary"><th className="pb-2 pr-2 font-semibold">Account</th><th className="pb-2 pr-2 font-semibold">Risk</th><th className="pb-2 font-semibold">Next action</th></tr></thead>
          <tbody>
            {MOCK_ITEMS.map((item) => (
              <tr key={item.name} className="border-b border-ac-light-gray align-top last:border-0">
                <th scope="row" className="py-2.5 pr-2 font-medium text-ac-dark">{item.name}</th>
                <td className="py-2.5 pr-2"><span className={`rounded-md px-1.5 py-0.5 font-medium ${badge[item.level]}`}>{item.level}</span></td>
                <td className="py-2.5 text-ac-dark-secondary"><strong>{item.owner}</strong> · {item.action}</td>
              </tr>
            ))}
          </tbody>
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
