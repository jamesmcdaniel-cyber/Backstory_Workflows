import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, Download, FileText, LayoutDashboard, LibraryBig, ListChecks, ListOrdered, Loader2, Lock, MessageSquareText, RefreshCw, TableProperties, Upload, X } from 'lucide-react';
import claudeLogo from '@lobehub/icons-static-svg/icons/claude-color.svg';
import chatGptLogo from '@lobehub/icons-static-svg/icons/openai.svg';
import { SectionHero } from '../components/SectionHero';
import { ChatGptInstallSteps, PluginInstallSteps } from '../components/PluginInstallSteps';
import { BuildProgress } from '../components/BuildProgress';
import { SkillLibrary } from '../components/SkillLibrary';
import { SKILL_LIBRARY } from '../data/skillLibrary';
import { Button } from '../components/ui/Button';
import { CopyButton } from '../components/ui/CopyButton';
import { cn } from '../lib/cn';
import { pluginBuilderRequest, recordAssistantEvent } from '../lib/assistant';
import { BRIEF_KIT, PLATFORMS, PLATFORM_LABEL, pluginPaths, pluginScripts, skillMdPath, testPlan, validatePlugin } from '../lib/pluginFormat';
import { allPluginFiles, downloadPlugin } from '../lib/pluginPackage';
import { skillRuntimeFiles } from '../lib/skillRuntimeFiles';
import { runScriptTests, warmPython } from '../lib/scriptTests';
import { SetupFiles } from '../components/SetupFiles';
import { EditSkill } from '../components/EditSkill';
import { SkillDryRun } from '../components/SkillDryRun';
import { composeSkillUseCase, DATA_SOURCES, intakeReady, OUTPUT_FORMATS, preserveFitAnswers } from '../lib/skillIntake';

// One saved session per platform, so switching tabs never loses a build.
const storageKey = (platform) => (platform === 'claude' ? 'backstory.pluginBuilder' : `backstory.pluginBuilder.${platform}`);
// Rounds of model repair for a script whose tests fail, before the page gives up.
const MAX_FIXES = 2;
const TESTING = new Set(['waiting', 'running', 'fixing']);
const AUDIENCES = ['Rep', 'Sales manager', 'Sales leader', 'AM / CSM', 'RevOps'];
const CADENCES = [
  { value: 'on_request', label: 'When someone asks' },
  { value: 'daily', label: 'Every weekday' },
  { value: 'weekly', label: 'Every week' },
];
const CADENCE_LABEL = { on_request: 'On request', daily: 'Daily', weekly: 'Weekly' };
const OUTPUT_LABEL = { chat: 'Answers in chat', brief: 'Publishes a page' };
// Both tabs build a skill. Claude's comes in the ZIP shape Claude installs
// (under Customize > Plugins); ChatGPT's is a ChatGPT skill.
const NOUN = { claude: 'skill', chatgpt: 'skill' };
const BUILD_STEPS = [
  { id: 'describe', label: 'Define the outcome', detail: 'Audience, data and delivery' },
  { id: 'fit', label: 'Confirm the fit', detail: 'Capabilities and guardrails' },
  { id: 'plugin', label: 'Build and verify', detail: 'Files, BCA checks and download' },
];
const INTAKE_STEPS = [
  { id: 'outcome', label: 'Outcome', title: 'Define the outcome', help: 'Describe the outcome, or choose an audience and add a goal.' },
  { id: 'data', label: 'Data and actions', title: 'Choose data and actions', help: 'Choose a data source and describe what the skill should do.' },
  { id: 'delivery', label: 'Delivery', title: 'Design the delivery', help: 'Choose an output format to check what Backstory can support.' },
];
const EDIT_STEPS = [
  { id: 'upload', label: 'Describe the edit', detail: 'Upload a skill and request changes' },
  { id: 'plan', label: 'Confirm the fit', detail: 'Review the proposed changes' },
  { id: 'editing', label: 'Edit and verify', detail: 'Review, test and download' },
];
const FORMAT_ICONS = { chat: MessageSquareText, brief: LayoutDashboard, ranked: ListOrdered, table: TableProperties };

const STARTERS = [
  { label: 'Renewal risk brief', audience: 'Sales leader', cadence: 'weekly', outputFormat: 'brief', text: 'Every Monday, help sales leaders see which renewals due in the next 120 days need intervention, why, and where a leader should step in this week.' },
  { label: 'Weekly pipeline review', audience: 'Sales manager', cadence: 'weekly', outputFormat: 'ranked', text: 'Help sales managers focus weekly coaching on open deals that have gone quiet or have no decision-maker engaged, with questions to ask each rep.' },
  { label: 'Exec sponsor tracker', audience: 'Sales leader', cadence: 'weekly', outputFormat: 'ranked', text: 'Help sales leaders see which large accounts lack recent executive engagement and decide where an executive-to-executive touch is needed.' },
  { label: 'Deal hygiene audit', audience: 'RevOps', cadence: 'weekly', outputFormat: 'table', text: 'Help RevOps identify open opportunities with missing next steps, single-threaded engagement or no recent two-way contact, and show what each owner should fix.' },
  { label: 'QBR prep', audience: 'AM / CSM', cadence: 'on_request', outputFormat: 'brief', text: 'Help an account manager prepare for a QBR with a reliable view of recent activity, engaged people, open risks, commitments and a proposed agenda.' },
  { label: 'Call prep', audience: 'Rep', cadence: 'on_request', outputFormat: 'chat', text: 'Help a rep walk into a customer call knowing what happened recently, who is engaged, what is at risk and what to ask.' },
];

const START_PATHS = [
  { value: 'guided', label: 'Guided questions', description: 'Describe the outcome and add details about the audience, goal and data.', icon: ListChecks },
  { value: 'edit', label: 'Upload and modify', description: 'Start from a Claude plugin or ChatGPT skill you already have.', icon: Upload },
];

const FIT = {
  strong: { label: 'Good fit', className: 'bg-ac-success/10 text-ac-success' },
  partial: { label: 'Works with limits', className: 'bg-ac-warning/15 text-ac-warning' },
  not_supported: { label: 'Not possible today', className: 'bg-ac-coral/10 text-ac-coral-dark' },
};

const EMPTY = {
  mode: 'guided', step: 'describe', intakeStep: 'outcome', useCase: '', audience: '', audienceOther: '', cadence: '', goal: '', challenges: '',
  dataSources: [], availableData: '', skillActions: '', outputFormat: '', outputNotes: '', tried: '', setup: '', attachments: [],
  scope: null, scopedUseCase: '', answers: {}, plugin: null, fileStatus: {}, timing: {},
  sampleRequest: '',
};

const fieldClass = 'w-full rounded-lg border border-ac-light-gray bg-ac-warm-white px-3 py-2.5 text-[14px] leading-6 text-ac-dark outline-none transition-colors focus:border-ac-coral focus:bg-white';
const labelClass = 'text-sm font-semibold text-ac-dark';
const eyebrowClass = 'mb-3 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ac-med-gray';

function loadSaved(platform) {
  try {
    const saved = { ...EMPTY, ...JSON.parse(sessionStorage.getItem(storageKey(platform)) || '{}') };
    // A reload stops any file still being written; offer a retry instead of a spinner forever.
    const fileStatus = Object.fromEntries(Object.entries(saved.fileStatus || {}).map(([path, status]) => [path, status === 'writing' ? 'error' : status]));
    // Tests stopped by a reload are reported as not run, with a button to run them again.
    const tests = saved.plugin?.tests && Object.fromEntries(Object.entries(saved.plugin.tests).map(([name, test]) => [name, TESTING.has(test.status) ? { ...test, status: 'stopped' } : test]));
    const mode = saved.mode === 'edit' ? 'edit' : 'guided';
    return { ...saved, mode, fileStatus, plugin: saved.plugin && { ...saved.plugin, tests } };
  } catch {
    return EMPTY;
  }
}

// A missing or timed-out endpoint rejects with a raw path or a fetch error, which
// means nothing to the person using the page. Server-written messages pass through.
function friendlyError(error) {
  const message = error?.message || '';
  if (!message || message.startsWith('/api/') || error instanceof TypeError) {
    return 'The Skill Builder could not respond. Please try again.';
  }
  return message;
}

// The blueprint without the written files: what the server needs to write one file.
function blueprintOf(plugin) {
  const { files, tests, ...blueprint } = plugin;
  return blueprint;
}

function Stepper({ steps, current, onBack, busy }) {
  const index = Math.max(0, steps.findIndex((step) => step.id === current));
  const active = steps[index];
  return (
    <nav className="sticky top-[72px] z-10 order-first self-start bg-white lg:static lg:shrink-0 lg:self-stretch" aria-label="Build progress">
      <div className="flex items-center gap-3 border-b border-ac-light-gray py-2 lg:hidden">
        <span className="rounded-full bg-ac-coral/10 px-3 py-1 text-sm font-semibold text-ac-coral-dark">Step {index + 1} of {steps.length}</span>
        <span className="text-sm font-semibold text-ac-dark" aria-current="step">{active.label}</span>
      </div>
      <div className="hidden rounded-xl border border-ac-light-gray bg-white p-3.5 lg:block">
        <p className="mb-3 px-2 text-sm font-semibold text-ac-dark">Build progress</p>
        <ol aria-label="Skill build steps">
          {steps.map((step, i) => {
            const completed = i < index;
            const Row = completed ? 'button' : 'div';
            return (
              <li key={step.id} aria-current={i === index ? 'step' : undefined} className="relative pb-2 last:pb-0">
                {i < steps.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[22px] top-9 w-px translate-y-2 bg-ac-light-gray" />}
                <Row
                  {...(completed ? { type: 'button', disabled: busy, onClick: () => onBack(step.id), 'aria-label': `Return to ${step.label}` } : {})}
                  className={cn(
                    'relative flex w-full items-start gap-2.5 rounded-lg px-2 py-2.5 text-left',
                    i === index && 'bg-ac-coral/10',
                    completed && 'enabled:cursor-pointer enabled:hover:bg-ac-coral/10 disabled:opacity-60',
                  )}
                >
                  <span className={cn(
                    'grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-semibold',
                    completed ? 'border-ac-coral/20 bg-white text-ac-coral-dark' : i === index ? 'border-ac-coral bg-ac-coral text-white' : 'border-ac-light-gray bg-white text-ac-dark-secondary',
                  )}>
                    {completed ? <Check size={15} aria-hidden="true" /> : i + 1}
                  </span>
                  <span>
                    <span className={cn('block text-sm font-semibold', i === index || completed ? 'text-ac-coral-dark' : 'text-ac-dark', completed && 'underline decoration-ac-coral/40 underline-offset-2')}>{step.label}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-ac-dark-secondary">{step.detail}</span>
                  </span>
                </Row>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}

function ErrorNote({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-ac-coral/10 px-3 py-2 text-[13px] leading-5 text-ac-coral-dark">
      <AlertTriangle size={15} className="mt-0.5 shrink-0" /> {message}
    </p>
  );
}

function Busy({ children }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-[13px] text-ac-dark-secondary">
      <Loader2 size={15} className="animate-spin text-ac-coral" /> {children}
    </span>
  );
}

function Chip({ selected, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'rounded-lg border px-3 py-1.5 text-left text-[13px] transition-colors',
        selected ? 'border-ac-coral bg-ac-coral/10 text-ac-coral-dark' : 'border-ac-light-gray bg-white text-ac-dark-secondary hover:border-ac-coral',
      )}
    >
      {children}
    </button>
  );
}

function ToolChips({ tools }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {tools.map((tool) => (
        <code key={tool} className="rounded-md bg-ac-cream px-2 py-0.5 font-mono text-[11.5px] text-ac-dark-secondary">{tool}</code>
      ))}
    </div>
  );
}

function AudienceQuestion({ state, update }) {
  return (
    <fieldset>
      <legend className={cn(labelClass, 'mb-1.5')}>Who is it for?</legend>
      <div className="flex flex-wrap gap-1.5">
        {AUDIENCES.map((audience) => (
          <Chip key={audience} selected={!state.audienceOther && state.audience === audience} onClick={() => update({ audience: state.audience === audience && !state.audienceOther ? '' : audience, audienceOther: '' })}>
            {audience}
          </Chip>
        ))}
      </div>
      <input
        aria-label="Another role or team"
        maxLength={120}
        className={cn(fieldClass, 'mt-2 py-1.5 text-[13px]')}
        value={state.audienceOther}
        onChange={(event) => update({ audienceOther: event.target.value, audience: '' })}
        placeholder="Or name another role or team"
      />
    </fieldset>
  );
}

function CadenceQuestion({ state, update }) {
  return (
    <fieldset>
      <legend className={cn(labelClass, 'mb-1.5')}>How often should it run? <span className="font-normal text-ac-med-gray">Optional</span></legend>
      <div className="flex flex-wrap gap-1.5">
        {CADENCES.map((cadence) => (
          <Chip key={cadence.value} selected={state.cadence === cadence.value} onClick={() => update({ cadence: state.cadence === cadence.value ? '' : cadence.value })}>
            {cadence.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

function OutputQuestion({ platform, state, update }) {
  return (
    <div>
      <fieldset>
        <legend className={labelClass}>Output format</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {OUTPUT_FORMATS.map((format) => {
            const Icon = FORMAT_ICONS[format.value];
            return (
              <label key={format.value} className="relative min-w-0 cursor-pointer">
                <input type="radio" name={`output-format-${platform}`} value={format.value} checked={state.outputFormat === format.value} onChange={() => update({ outputFormat: format.value })} className="peer sr-only" />
                <span className="flex h-full flex-col rounded-lg border border-ac-light-gray bg-white p-3 transition-colors hover:border-ac-coral peer-checked:border-ac-coral peer-checked:bg-ac-coral/10 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ac-coral">
                  <span className="mb-2 flex items-center justify-between text-ac-coral-dark">
                    <Icon size={18} aria-hidden="true" />
                    {state.outputFormat === format.value && <Check size={16} aria-hidden="true" />}
                  </span>
                  <span className="text-sm font-semibold text-ac-dark">{format.label}</span>
                  <span className="mt-0.5 text-xs leading-5 text-ac-dark-secondary">{format.description}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <label htmlFor={`plugin-output-notes-${platform}`} className={cn(labelClass, 'mt-4 block')}>Layout preferences <span className="font-normal text-ac-med-gray">Optional</span></label>
      <textarea
        id={`plugin-output-notes-${platform}`}
        rows={2}
        maxLength={300}
        className={cn(fieldClass, 'mt-1.5')}
        value={state.outputNotes}
        onChange={(event) => update({ outputNotes: event.target.value })}
        placeholder="Put actions first, group by region, include dated evidence, use these columns…"
      />
    </div>
  );
}

function OptionalContext({ platform, state, update }) {
  return (
    <details className="group rounded-xl border border-ac-light-gray bg-ac-warm-white p-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ac-dark [&::-webkit-details-marker]:hidden">
        <span>Field details, examples or prior attempts <span className="font-normal text-ac-med-gray">Optional</span></span>
        <ChevronDown size={17} aria-hidden="true" className="shrink-0 group-open:rotate-180" />
      </summary>
      <p className="mt-1 text-[13px] leading-5 text-ac-dark-secondary">Use this when exact CRM fields, thresholds, an existing report or a failed attempt would change what gets built.</p>
      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div>
          <label htmlFor={`plugin-setup-${platform}`} className={cn(labelClass, 'block')}>Data and field details</label>
          <textarea
            id={`plugin-setup-${platform}`}
            rows={3}
            maxLength={3000}
            className={cn(fieldClass, 'mt-1.5')}
            value={state.setup}
            onChange={(event) => update({ setup: event.target.value })}
            placeholder="CRM field API names, regions, teams, thresholds or rules you already use…"
          />
          <SetupFiles platform={platform} files={state.attachments || []} onChange={(attachments) => update({ attachments })} />
        </div>
        <div>
          <label htmlFor={`plugin-tried-${platform}`} className={cn(labelClass, 'block')}>What have you already tried?</label>
          <textarea
            id={`plugin-tried-${platform}`}
            rows={4}
            maxLength={4000}
            className={cn(fieldClass, 'mt-1.5')}
            value={state.tried}
            onChange={(event) => update({ tried: event.target.value })}
            placeholder="It gave a different answer each time, missed the records I meant, or used the wrong fields…"
          />
        </div>
      </div>
    </details>
  );
}

function DescribeStep({ platform, state, update, busy, error, onSubmit }) {
  const index = Math.max(0, INTAKE_STEPS.findIndex((item) => item.id === state.intakeStep));
  const step = INTAKE_STEPS[index];
  const last = index === INTAKE_STEPS.length - 1;
  const ready = intakeReady(state, step.id);
  const heading = useRef(null);
  const dataSources = state.dataSources || [];
  const toggleDataSource = (source) => update({ dataSources: dataSources.includes(source) ? dataSources.filter((item) => item !== source) : [...dataSources, source] });

  function move(next) {
    update({ intakeStep: INTAKE_STEPS[next].id });
    requestAnimationFrame(() => heading.current?.focus());
  }

  return (
    <form
      className="surface-card divide-y divide-ac-light-gray"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || busy) return;
        if (last) onSubmit();
        else move(index + 1);
      }}
    >
      <ol aria-label="Intake progress" className="grid grid-cols-3 gap-2 px-5 pb-3 pt-4 sm:px-6">
        {INTAKE_STEPS.map((item, i) => (
          <li key={item.id} aria-current={i === index ? 'step' : undefined} className={cn('border-b-2 pb-2 text-xs leading-5 sm:text-sm', i <= index ? 'border-ac-coral text-ac-coral-dark' : 'border-ac-light-gray text-ac-dark-secondary', i === index && 'font-semibold')}>
            <span className="mr-1 tabular-nums">{i + 1}.</span>{item.label}
          </li>
        ))}
      </ol>
      <section aria-labelledby={`intake-heading-${platform}`} className="p-5 sm:p-6">
        <h2 id={`intake-heading-${platform}`} ref={heading} tabIndex={-1} className="mb-4 scroll-mt-32 font-display text-xl font-bold text-ac-dark outline-none lg:scroll-mt-24">{step.title}</h2>
        {step.id === 'outcome' && (
          <>
            <label htmlFor={`plugin-use-case-${platform}`} className={labelClass}>Describe the outcome you want</label>
            <p id={`plugin-outcome-help-${platform}`} className="mt-1 text-sm leading-6 text-ac-dark-secondary">Who needs it, what should it help them do, and what data can they use?</p>
            <textarea
              id={`plugin-use-case-${platform}`}
              aria-describedby={`plugin-outcome-help-${platform}`}
              rows={4}
              maxLength={1500}
              className={cn(fieldClass, 'mt-2')}
              value={state.useCase}
              onChange={(event) => update({ useCase: event.target.value })}
              placeholder="Our regional sales directors need to focus coaching time on the deals most likely to slip. They can access… The result should help them…"
            />
            <div className="mt-3">
              <div className={cn(labelClass, 'mb-1.5')}>Or use an example</div>
              <div className="flex flex-wrap gap-1.5">
                {STARTERS.map((starter) => (
                  <Chip key={starter.label} selected={state.useCase === starter.text} onClick={() => update({ useCase: starter.text, audience: starter.audience, audienceOther: '', cadence: starter.cadence, outputFormat: starter.outputFormat })}>
                    {starter.label}
                  </Chip>
                ))}
              </div>
            </div>
            <div className="mt-6 grid gap-5 border-t border-ac-light-gray pt-5 sm:grid-cols-2">
              <AudienceQuestion state={state} update={update} />
              <div>
                <label htmlFor={`plugin-goal-${platform}`} className={cn(labelClass, 'block')}>What goal should it achieve?</label>
                <textarea id={`plugin-goal-${platform}`} rows={3} maxLength={300} className={cn(fieldClass, 'mt-1.5')} value={state.goal} onChange={(event) => update({ goal: event.target.value })} placeholder="Help managers focus coaching time on the deals that need intervention this week." />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`plugin-challenges-${platform}`} className={cn(labelClass, 'block')}>What challenges are they facing? <span className="font-normal text-ac-med-gray">Optional</span></label>
                <textarea id={`plugin-challenges-${platform}`} rows={3} maxLength={300} className={cn(fieldClass, 'mt-1.5')} value={state.challenges} onChange={(event) => update({ challenges: event.target.value })} placeholder="Reports are inconsistent, risks are found too late, and every manager reviews a different set of signals…" />
              </div>
            </div>
          </>
        )}
        {step.id === 'data' && (
          <div className="space-y-5">
            {ready && <p className="text-sm leading-6 text-ac-dark-secondary">If your outcome already covers these details, you can continue.</p>}
            <fieldset>
              <legend className={cn(labelClass, 'mb-1.5')}>What data can they access?</legend>
              <div className="flex flex-wrap gap-1.5">{DATA_SOURCES.map((source) => <Chip key={source} selected={dataSources.includes(source)} onClick={() => toggleDataSource(source)}>{source}</Chip>)}</div>
              <textarea rows={2} maxLength={400} aria-label="Other available data or fields" className={cn(fieldClass, 'mt-2')} value={state.availableData} onChange={(event) => update({ availableData: event.target.value })} placeholder="Other sources or exact fields, if known. Field API names can also be added later." />
            </fieldset>
            <div>
              <label htmlFor={`plugin-actions-${platform}`} className={cn(labelClass, 'block')}>What should the skill do?</label>
              <textarea id={`plugin-actions-${platform}`} rows={4} maxLength={400} className={cn(fieldClass, 'mt-1.5')} value={state.skillActions} onChange={(event) => update({ skillActions: event.target.value })} placeholder="Review open deals, identify risk with dated evidence, prioritize them and recommend the next coaching question…" />
            </div>
            <CadenceQuestion state={state} update={update} />
          </div>
        )}
        {last && (
          <div className="space-y-5">
            <OutputQuestion platform={platform} state={state} update={update} />
            <OptionalContext platform={platform} state={state} update={update} />
            <p className="text-xs leading-5 text-ac-dark-secondary">What you type and upload goes to our AI provider to build the skill. Leave out customer names and confidential information.</p>
            <ErrorNote message={error} />
          </div>
        )}
      </section>

      <div className="space-y-3 rounded-b-xl bg-ac-warm-white px-5 py-4 sm:px-6">
        {busy && <Busy>Checking what Backstory can do here…</Busy>}
        {!ready && <p className="text-sm text-ac-dark-secondary">{step.help}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {index > 0 && <Button type="button" variant="secondary" disabled={busy} onClick={() => move(index - 1)}><ArrowLeft size={15} aria-hidden="true" /> Back</Button>}
          <Button className="ml-auto" type="submit" disabled={!ready || busy}>
            {last ? 'Check Backstory fit' : 'Continue'} <ArrowRight size={15} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </form>
  );
}

function FitStep({ platform, state, update, busy, error, onBuild, onBack, onUseAlternative }) {
  const noun = NOUN[platform];
  const { scope, answers } = state;
  const fit = FIT[scope.fit] || FIT.partial;
  const buildable = scope.fit !== 'not_supported';
  const setAnswer = (index, value) => update({ answers: { ...answers, [index]: value } });
  return (
    <div className="surface-card p-5 sm:p-6">
      <h2 className="mb-4 font-display text-xl font-bold text-ac-dark">Confirm the fit</h2>
      <div className="grid gap-x-8 gap-y-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="min-w-0">
      <span className={cn('inline-block rounded-md px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em]', fit.className)}>{fit.label}</span>
      <p className="mt-3 font-display text-[18px] font-bold leading-snug text-ac-dark">{scope.verdict}</p>

      {scope.whyItFailed && (
        <section className="mt-4 rounded-lg bg-ac-cream p-4">
          <h2 className={eyebrowClass}>Why that happened</h2>
          <p className="text-[14px] leading-6 text-ac-dark">{scope.whyItFailed}</p>
        </section>
      )}

      {scope.plan.length > 0 && (
        <section className="mt-5">
          <h2 className={eyebrowClass}>What each run will do</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-[14px] leading-6 text-ac-dark-secondary">
            {scope.plan.map((item) => <li key={item}>{item}</li>)}
          </ol>
        </section>
      )}

      {scope.stopsAt.length > 0 && (
        <section className="mt-5">
          <h2 className={eyebrowClass}>Where it stops</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-[14px] leading-6 text-ac-dark-secondary">
            {scope.stopsAt.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      )}

      {scope.tools.length > 0 && (
        <section className="mt-5">
          <h2 className={eyebrowClass}>Backstory tools it will use</h2>
          <ToolChips tools={scope.tools} />
        </section>
      )}

      </div>

      <div className="min-w-0 lg:border-l lg:border-ac-light-gray lg:pl-10">
      {scope.questions.length > 0 && (
        <section className="border-t border-ac-light-gray pt-5 lg:border-t-0 lg:pt-0">
          <h2 className="font-display text-[15px] font-bold text-ac-dark">A few quick choices</h2>
          <p className="mt-0.5 text-[13px] text-ac-dark-secondary">Skip any you don't mind. The {noun} will use a sensible default, which you can change later in its settings.</p>
          <div className="mt-3 space-y-4">
            {scope.questions.map((item, index) => (
              <fieldset key={item.question}>
                <legend className="mb-1.5 text-[14px] font-medium text-ac-dark">{item.question}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {item.options.map((option) => (
                    <Chip key={option} selected={answers[index] === option} onClick={() => setAnswer(index, answers[index] === option ? '' : option)}>{option}</Chip>
                  ))}
                </div>
                <input
                  aria-label={`Your own answer: ${item.question}`}
                  maxLength={500}
                  className={cn(fieldClass, 'mt-2 py-1.5 text-[13px]')}
                  value={item.options.includes(answers[index]) ? '' : answers[index] || ''}
                  onChange={(event) => setAnswer(index, event.target.value)}
                  placeholder="Or type your own"
                />
              </fieldset>
            ))}
          </div>
        </section>
      )}

      {scope.alternative && (
        <section className="rounded-lg bg-ac-cream p-4">
          <h2 className={eyebrowClass}>The closest thing that works</h2>
          <p className="text-[14px] leading-6 text-ac-dark">{scope.alternative}</p>
          <Button className="mt-3" size="sm" disabled={busy} onClick={onUseAlternative}>Use this instead <ArrowRight size={14} /></Button>
        </section>
      )}
      {!scope.questions.length && !scope.alternative && buildable && (
        <p className="text-[14px] leading-6 text-ac-dark-secondary">Nothing to decide here: the {noun} starts from sensible defaults, and you can change them later in its settings or with "Change something".</p>
      )}
      </div>
      </div>

      <ErrorNote message={error} />
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {buildable && <Button disabled={busy} onClick={onBuild}>Build my {noun} <ArrowRight size={15} /></Button>}
        <Button variant="secondary" disabled={busy} onClick={onBack}><ArrowLeft size={15} /> Edit use case</Button>
        {busy && !(buildable && state.timing?.phase === 'design') && <Busy>{buildable ? `Designing your ${noun}…` : 'Checking the new use case…'}</Busy>}
      </div>
      {busy && buildable && state.timing?.phase === 'design' && <BuildProgress noun={noun} timing={state.timing} className="mt-5" />}
    </div>
  );
}

function StatusIcon({ status }) {
  if (status === 'done') return <Check size={14} className="shrink-0 text-ac-success" />;
  if (status === 'error') return <X size={14} className="shrink-0 text-ac-coral-dark" />;
  if (status === 'kit') return <Lock size={13} className="shrink-0 text-ac-med-gray" />;
  return <Loader2 size={14} className="shrink-0 animate-spin text-ac-coral" />;
}

const TEST_LABEL = {
  waiting: 'Waiting to test',
  running: 'Running its tests in Python',
  fixing: 'Tests failed; fixing',
  passed: 'Tests passed',
  failed: 'Tests failed',
  stopped: 'Tests not run',
};

function testIcon(status) {
  if (status === 'passed') return 'done';
  if (status === 'failed' || status === 'stopped') return 'error';
  return 'writing';
}

function ScriptTestList({ plugin }) {
  const scripts = pluginScripts(plugin);
  if (!scripts.length) return null;
  return (
    <ul className="space-y-1.5 text-[13.5px] leading-5">
      {scripts.map((item) => {
        const test = plugin.tests?.[item.name] || { status: 'stopped' };
        return (
          <li key={item.name} className="flex items-center gap-2">
            <StatusIcon status={testIcon(test.status)} />
            <code className="font-mono text-[12.5px] text-ac-dark">{item.script}</code>
            <span className="min-w-0 truncate text-ac-med-gray">
              {TEST_LABEL[test.status]}
              {test.status === 'passed' && ` (${test.testsRun})`}
              {test.attempts > 0 && ` · ${test.attempts} fix${test.attempts === 1 ? '' : 'es'}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Progress({ noun, plugin, fileStatus, timing, onRetry, testing }) {
  return (
    <section className="mt-4 rounded-lg bg-ac-cream p-4">
      <BuildProgress noun={noun} plugin={plugin} fileStatus={fileStatus} timing={timing} className="mb-4" />
      <h2 className={eyebrowClass}>{testing && !plugin.plan.some((item) => fileStatus[item.path] === 'writing') ? `Testing your ${noun}'s scripts` : `Writing your ${noun}`}</h2>
      <ul className="space-y-1.5 text-[13.5px] leading-5">
        {plugin.plan.map((item) => (
          <li key={item.path} className="flex items-center gap-2">
            <StatusIcon status={fileStatus[item.path]} />
            <code className="font-mono text-[12.5px] text-ac-dark">{item.path}</code>
            <span className="min-w-0 truncate text-ac-med-gray">{item.purpose}</span>
            {fileStatus[item.path] === 'error' && (
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => onRetry(item.path)}><RefreshCw size={13} /> Retry</Button>
            )}
          </li>
        ))}
        {plugin.output === 'brief' && (
          <li className="flex items-center gap-2 text-ac-dark-secondary">
            <StatusIcon status="kit" /> Page kit: {BRIEF_KIT.length} tested files, shipped as is
          </li>
        )}
      </ul>
      {pluginScripts(plugin).length > 0 && (
        <div className="mt-3 border-t border-ac-light-gray pt-3">
          <ScriptTestList plugin={plugin} />
        </div>
      )}
      {pluginScripts(plugin).length > 0 && (
        <p className="mt-3 text-[12.5px] text-ac-med-gray">Each script runs its tests in Python in your browser. The first run downloads Python (about 10 MB).</p>
      )}
    </section>
  );
}

function FileBrowser({ plugin, files, fileStatus }) {
  const paths = pluginPaths(plugin);
  const skillMd = skillMdPath(plugin);
  const [selected, setSelected] = useState(skillMd);
  const current = paths.includes(selected) ? selected : skillMd;
  const kitPaths = new Set(BRIEF_KIT.map((item) => `skills/${plugin.name}/${item.path}`));
  const writing = (path) => {
    const relative = path.replace(`skills/${plugin.name}/`, '');
    return fileStatus[relative] && fileStatus[relative] !== 'done';
  };
  const content = files[current] || '';
  return (
    <div className="overflow-hidden rounded-xl border border-wf-border lg:grid lg:grid-cols-[230px_minmax(0,1fr)]">
      <nav aria-label="Files" className="border-b border-wf-border bg-[#1c262c] p-2 lg:border-b-0 lg:border-r">
        <ul className="flex gap-1 overflow-x-auto lg:block lg:space-y-0.5">
          {paths.map((path) => (
            <li key={path} className="shrink-0">
              <button
                type="button"
                onClick={() => setSelected(path)}
                aria-current={path === current ? 'true' : undefined}
                className={cn('flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left font-mono text-[11.5px] transition-colors', path === current ? 'bg-white/10 text-white' : 'text-[#9fb4bd] hover:text-white')}
              >
                {kitPaths.has(path) ? <Lock size={11} className="shrink-0 opacity-70" /> : <FileText size={11} className="shrink-0 opacity-70" />}
                <span className="truncate" title={path}>{path.replace(`skills/${plugin.name}/`, '')}</span>
                {writing(path) && <Loader2 size={11} className="ml-auto shrink-0 animate-spin" />}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2 bg-[#1c262c] px-3.5 py-2 font-mono text-[12px] font-semibold text-[#9fb4bd]">
          <span className="min-w-0 truncate">{plugin.name}/{current}</span>
          {kitPaths.has(current) && <span className="shrink-0 font-normal">Shipped as is</span>}
        </div>
        <pre className="max-h-[640px] overflow-auto whitespace-pre-wrap break-words bg-wf-bg p-4 font-mono text-[12.5px] leading-6 text-wf-text"><code>{writing(current) ? 'Writing…' : content}</code></pre>
      </div>
    </div>
  );
}

// Backstory Studio's six test levels for this skill. The builder runs level 1;
// the rest need the person's tenant, data and a second reviewer.
function TestPlanPanel({ plugin }) {
  return (
    <section className="surface-card p-5">
      <h2 className={eyebrowClass}>Six-part BCA assessment</h2>
      <p className="mb-3 text-[12.5px] leading-5 text-ac-med-gray">The existing six gates stay in place. The builder ran level 1; start level 3 before any run on real data.</p>
      <ol className="space-y-2">
        {testPlan(plugin).map((level) => (
          <li key={level.level}>
            <details open={level.level === 3}>
              <summary className="cursor-pointer text-[13.5px] font-medium text-ac-dark">
                {level.level === 1 && <Check size={13} className="mr-1 inline text-ac-success" aria-label="Done" />}
                {level.level}. {level.title} <span className="font-normal text-ac-med-gray">· {level.who}</span>
              </summary>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] leading-5 text-ac-dark-secondary">
                {level.items.map((item) => <li key={item}>{item.replace(/`/g, '')}</li>)}
              </ul>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}

function TestsPanel({ platform, plugin, busy, onRunTests }) {
  const scripts = pluginScripts(plugin);
  if (!scripts.length) return null;
  const testing = scripts.some((item) => TESTING.has(plugin.tests?.[item.name]?.status));
  return (
    <section className="surface-card p-5">
      <h2 className={eyebrowClass}>Script tests</h2>
      <ScriptTestList plugin={plugin} />
      {scripts.map((item) => plugin.tests?.[item.name]?.output && (
        <details key={item.name} className="mt-3">
          <summary className="cursor-pointer text-[12.5px] font-medium text-ac-coral-dark">Test output: {item.name}.py</summary>
          <pre className="mt-2 max-h-[280px] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-wf-bg p-3 font-mono text-[11.5px] leading-5 text-wf-text">{plugin.tests[item.name].output}</pre>
        </details>
      ))}
      <p className="mt-3 text-[12px] leading-5 text-ac-med-gray">
        The tests are written separately from each script, from the same contract, and run in Python in your browser. {platform === 'chatgpt' ? 'They run here before you download; the skill itself carries only what ChatGPT needs to do the job.' : 'They ship with the skill, so you can run them again after any change.'}
      </p>
      {!testing && <Button className="mt-3" size="sm" variant="secondary" disabled={busy} onClick={onRunTests}><RefreshCw size={13} /> Run the tests again</Button>}
    </section>
  );
}

function PluginStep({ platform, state, active, busy, error, testing, writing, validation, onRefine, onRetry, onRebuild, onReset, onSampleRequestChange }) {
  const host = PLATFORM_LABEL[platform];
  const { plugin, fileStatus } = state;
  const [change, setChange] = useState('');
  const changeRef = useRef(null);
  const testRef = useRef(null);
  const failed = plugin.plan.some((item) => fileStatus[item.path] === 'error');
  const files = useMemo(() => allPluginFiles(plugin), [plugin]);
  const runtimeFiles = useMemo(() => skillRuntimeFiles(plugin, files), [plugin, files]);
  const skillMd = files[skillMdPath(plugin)] || '';
  const previewInstructions = [
    skillMd,
    JSON.stringify(plugin.settings || {}).slice(0, 2500),
    Object.entries(plugin.files || {}).filter(([path]) => path.endsWith('/framework.md')).map(([, content]) => content.slice(0, 4000)).join('\n'),
  ].join('\n\n').slice(0, 22000);
  const format = plugin.output === 'chat' ? 'chat' : ['ranked', 'table'].includes(state.outputFormat) ? state.outputFormat : 'brief';
  return (
    <div className="min-w-0 space-y-5">
      <div className="surface-card p-6">
        <div className="flex flex-wrap gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ac-dark-secondary">
          <span className="rounded-md bg-ac-cream px-2 py-0.5">v{plugin.version}</span>
          <span className="rounded-md bg-ac-cream px-2 py-0.5">{CADENCE_LABEL[plugin.cadence]}</span>
          <span className="rounded-md bg-ac-cream px-2 py-0.5">{OUTPUT_LABEL[plugin.output]}</span>
        </div>
        <h2 className="mt-3 break-words font-display text-[20px] font-bold text-ac-dark">{plugin.title}</h2>
        <p className="mt-1.5 text-[14px] leading-6 text-ac-dark-secondary">{plugin.summary}</p>
        {plugin.question && <blockquote className="mt-3 border-l-2 border-ac-coral pl-3 text-[14px] italic leading-6 text-ac-dark">{plugin.question}</blockquote>}

        <div ref={testRef} hidden={writing || busy || !skillMd} tabIndex={-1} className="mt-4 scroll-mt-24 outline-none">
          <SkillDryRun
            active={active}
            title={plugin.title}
            input={{
              platform,
              format,
              useCase: state.scopedUseCase || composeSkillUseCase(state),
              answers: (state.scope?.questions || []).map((item, index) => ({ question: item.question, answer: state.answers[index] || '' })),
              skillInstructions: previewInstructions,
              files: runtimeFiles,
            }}
            request={state.sampleRequest}
            onRequestChange={onSampleRequestChange}
            tools={plugin.tools || []}
            onEdit={() => {
              changeRef.current?.scrollIntoView({ block: 'center' });
              changeRef.current?.focus({ preventScroll: true });
            }}
            canRun={!writing && !busy && Boolean(skillMd)}
          />
        </div>
        {busy && state.timing?.phase === 'design' ? (
          <BuildProgress noun={NOUN[platform]} timing={state.timing} className="mt-4" />
        ) : writing ? (
          <Progress noun={NOUN[platform]} plugin={plugin} fileStatus={fileStatus} timing={state.timing} onRetry={onRetry} testing={testing} />
        ) : !validation.valid && (
          <div role="alert" className="mt-4 rounded-lg bg-ac-coral/10 p-3 text-[13.5px] leading-6 text-ac-coral-dark">
            <p className="font-semibold">This draft isn't ready to install, so the download is off.</p>
            <ul className="mt-1 list-disc pl-5">{validation.errors.map((item) => <li key={item}>{item}</li>)}</ul>
            <Button className="mt-3" size="sm" disabled={busy} onClick={onRebuild}><RefreshCw size={14} /> Build it again</Button>
          </div>
        )}
        {failed && !busy && <ErrorNote message="Some files couldn't be written. Retry them above." />}
      </div>

      <form
        className="surface-card p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (change.trim() && !busy && !writing) onRefine(change.trim(), () => setChange(''));
        }}
      >
        <label htmlFor={`plugin-change-${platform}`} className={cn(eyebrowClass, 'block')}>Edit and rerun</label>
        <textarea
          id={`plugin-change-${platform}`}
          ref={changeRef}
          rows={3}
          maxLength={1000}
          className={fieldClass}
          value={change}
          onChange={(event) => setChange(event.target.value)}
          placeholder="Add a region filter, flag deals quiet for 21 days instead, run it on Fridays… or paste what went wrong when you tried it."
        />
        <ErrorNote message={error} />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={!change.trim() || busy || writing}>Update skill</Button>
          {!writing && !busy && skillMd && (
            <Button type="button" variant="ghost" size="sm" onClick={() => {
              testRef.current?.scrollIntoView({ block: 'start' });
              testRef.current?.focus({ preventScroll: true });
            }}>Back to run</Button>
          )}
          {busy ? <Busy>Updating the design…</Busy> : <Button type="button" variant="ghost" size="sm" onClick={onReset}>Start over</Button>}
        </div>
      </form>

      {!busy && validation?.valid && (
        <div className="surface-card flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm font-semibold text-ac-dark">Ready to install in {host}?</p>
          <Button variant="secondary" onClick={() => { downloadPlugin(plugin); recordAssistantEvent('plugin_builder_download', { fileCount: Object.keys(files).length, output: plugin.output, platform }); }}>
            <Download size={15} /> Download {host} skill ZIP
          </Button>
        </div>
      )}

      {!writing && (
        <details className="surface-card p-5">
          <summary className="cursor-pointer text-sm font-semibold text-ac-dark">Generated skill files</summary>
          <div className="mt-4 space-y-3">
            <CopyButton text={files[skillMdPath(plugin)]} label="Copy SKILL.md" />
            <FileBrowser plugin={plugin} files={files} fileStatus={fileStatus} />
          </div>
        </details>
      )}
    </div>
  );
}

function PluginSidebar({ platform, plugin, hidden, busy, writing, validation, onRunTests }) {
  const host = PLATFORM_LABEL[platform];
  const chatgpt = platform === 'chatgpt';
  return (
    <aside hidden={hidden} aria-label="Skill installation and checks" className="order-last min-w-0 space-y-5 break-words lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:px-0.5 lg:pb-1">
      <section className="surface-card p-5">
        <h2 className={eyebrowClass}>Add it to {host}</h2>
        {chatgpt
          ? <ChatGptInstallSteps name={plugin.name} />
          : <PluginInstallSteps name={plugin.name} version={plugin.version} needsCode={plugin.output === 'brief'} tryIt="Start a new chat and try a prompt below." />}
      </section>

      <details className="surface-card p-5">
        <summary className="cursor-pointer text-sm font-semibold text-ac-dark">Package tests and BCA assessment</summary>
        <div className="mt-4 space-y-4">
          <TestsPanel platform={platform} plugin={plugin} busy={busy || writing} onRunTests={onRunTests} />
          {!writing && <TestPlanPanel plugin={plugin} />}
        </div>
      </details>

      {plugin.testPrompts.length > 0 && (
        <section className="surface-card p-5">
          <h2 className={eyebrowClass}>Try it</h2>
          <ul className="space-y-2.5">
            {plugin.testPrompts.map((prompt) => (
              <li key={prompt} className="rounded-lg bg-ac-cream p-3">
                <p className="text-[13.5px] leading-5 text-ac-dark">{prompt}</p>
                <CopyButton className="mt-2" text={prompt} />
              </li>
            ))}
          </ul>
          {plugin.cadence !== 'on_request' && plugin.testPrompts[0] && (
            <p className="mt-3 text-[12.5px] leading-5 text-ac-med-gray">
              {chatgpt
                ? `To run it on a schedule, create a scheduled task in ChatGPT with this prompt: "${String(plugin.settings?.schedule?.promptTemplate || '')}". Run the task once by hand before you rely on it.`
                : 'After the first good run, Claude offers to schedule it. Use "Run now" on the scheduled task once before you rely on it.'}
            </p>
          )}
        </section>
      )}

      {plugin.limits.length > 0 && (
        <section className="surface-card p-5">
          <h2 className={eyebrowClass}>Check when you read the output</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] leading-6 text-ac-dark-secondary">
            {plugin.limits.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      )}

      {validation && (
        <section className="surface-card p-5">
          <h2 className={eyebrowClass}>Checks</h2>
          <ul className="space-y-1.5 text-[13px] leading-5 text-ac-dark-secondary">
            {validation.checks.map((item) => (
              <li key={item.name} className="flex items-start gap-2">
                {item.passed ? <Check size={14} className="mt-0.5 shrink-0 text-ac-success" /> : <X size={14} className="mt-0.5 shrink-0 text-ac-coral-dark" />}
                <span><strong className="font-medium text-ac-dark">{item.name}.</strong> {item.detail}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] leading-5 text-ac-med-gray">{chatgpt
            ? "These check the skill's format, links and tool use. They don't run it against your data, so try it on a few real runs before you share it."
            : "These check the skill's format, links and tool use. They don't run it against your data, so judge a few runs with its rubric (evals/rubric.md) before you share it."}</p>
        </section>
      )}
    </aside>
  );
}

function BuilderFlow({ platform, active }) {
  const [state, setState] = useState(() => loadSaved(platform));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editPhase, setEditPhase] = useState('upload');
  const [editBusy, setEditBusy] = useState(false);
  const update = (patch) => setState((current) => ({ ...current, ...patch }));
  const mode = state.mode;
  const editing = mode === 'edit';
  const steps = editing ? EDIT_STEPS : BUILD_STEPS;
  const stage = editing ? (editPhase === 'review' ? 'editing' : editPhase) : state.step;
  const plugin = state.step === 'plugin' ? state.plugin : null;
  const testing = Boolean(plugin && pluginScripts(plugin).some((item) => TESTING.has(plugin.tests?.[item.name]?.status)));
  const writing = testing || Boolean(plugin?.plan.some((item) => state.fileStatus[item.path] !== 'done'));
  const validation = useMemo(() => (plugin && !writing ? validatePlugin(plugin) : null), [plugin, writing]);
  const navigationBusy = editing ? editBusy : busy
    || Object.values(state.fileStatus).includes('writing')
    || Object.values(state.plugin?.tests || {}).some((test) => TESTING.has(test.status));

  function returnToStep(step) {
    if (navigationBusy) return;
    if (editing) {
      setEditPhase(step);
      return;
    }
    setError('');
    update(step === 'describe' ? { step, intakeStep: 'outcome' } : { step });
  }

  // Survives a trip to the connect guide and back, since a built plugin costs minutes to redo.
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey(platform), JSON.stringify(state));
    } catch {
      /* the builder still works for this page view */
    }
  }, [state, platform]);

  const stageRef = useRef(null);
  const previousStage = useRef({ stage, editing });
  useEffect(() => {
    const previous = previousStage.current;
    previousStage.current = { stage, editing };
    // Background builds and switching paths should leave the user's focus alone.
    if (!active || previous.editing !== editing || previous.stage === stage) return;
    stageRef.current?.scrollIntoView({ block: 'start' });
    stageRef.current?.focus({ preventScroll: true });
  }, [active, editing, stage]);

  async function run(payload, onResult) {
    setBusy(true);
    setError('');
    try {
      return await onResult(await pluginBuilderRequest(payload));
    } catch (requestError) {
      setError(friendlyError(requestError));
      return null;
    } finally {
      setBusy(false);
    }
  }

  // The files go with the fit check and the design; the file writers work from the design.
  const withFiles = () => ((state.attachments || []).length ? { attachments: state.attachments.map(({ name, content }) => ({ name, content })) } : {});

  const base = (useCase = state.scopedUseCase || state.useCase) => ({
    platform,
    useCase,
    audience: state.audience || undefined,
    cadence: state.cadence || undefined,
    tried: state.tried || undefined,
    setup: state.setup || undefined,
    answers: (state.scope?.questions || []).map((item, index) => ({ question: item.question, answer: state.answers[index] || '' })),
  });

  function checkFit(useCase) {
    const submittedUseCase = useCase || composeSkillUseCase(state);
    update({ timing: {} });
    return run({ stage: 'scope', ...base(submittedUseCase), ...withFiles(), answers: undefined }, (scope) => {
      setState((current) => ({
        ...current,
        scopedUseCase: submittedUseCase,
        scope,
        answers: preserveFitAnswers(current.scope?.questions, current.answers, scope.questions),
        step: 'fit',
      }));
      recordAssistantEvent('plugin_builder_scope', { fit: scope.fit, platform, startPath: 'guided', outputFormat: state.outputFormat });
    });
  }

  function setFile(path, patch) {
    setState((current) => {
      if (!current.plugin) return current;
      const files = 'content' in patch ? { ...current.plugin.files, [path]: patch.content } : current.plugin.files;
      const timing = patch.status === 'writing' ? { ...current.timing, fileStarted: { ...current.timing?.fileStarted, [path]: Date.now() } } : current.timing;
      return { ...current, plugin: { ...current.plugin, files }, fileStatus: { ...current.fileStatus, [path]: patch.status }, timing };
    });
  }

  // Starts the clock for a build, an update or a retry.
  const startClock = (phase) => update({ timing: { startedAt: Date.now(), phase, fileStarted: {} } });

  // One request per file, all at once; each lands as it finishes.
  // The latest state, for work that finishes after several renders (a retried file, a test run).
  const stateRef = useRef(state);
  stateRef.current = state;

  // Resolves the written content, or null when the file couldn't be written.
  // A file that fails (a timeout, a busy model) gets one more try on its own
  // before the page asks the person to retry it.
  async function writeFile(plugin, path, extra = {}) {
    setFile(path, { status: 'writing' });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await pluginBuilderRequest({ stage: 'file', ...base(), blueprint: blueprintOf(plugin), path, ...extra });
        setFile(path, { status: 'done', content: result.content });
        return result.content;
      } catch {
        /* try once more */
      }
    }
    setFile(path, { status: 'error' });
    return null;
  }

  function setTest(name, patch) {
    const stamped = patch.status === 'running' || patch.status === 'fixing' ? { ...patch, startedAt: Date.now() } : patch;
    setState((current) => (current.plugin ? {
      ...current,
      plugin: { ...current.plugin, tests: { ...current.plugin.tests, [name]: { ...current.plugin.tests?.[name], ...stamped } } },
    } : current));
  }

  // Runs one script's tests in the browser. A failure goes back to the model
  // with the test output, up to MAX_FIXES times, and the fixed file replaces
  // the old one before the tests run again.
  async function testScript(plugin, item, files) {
    let current = { ...files };
    {
      if (!current[item.script] || !current[item.test]) {
        setTest(item.name, { status: 'stopped', output: 'The script or its tests were not written. Retry them above.' });
        return;
      }
      let attempts = 0;
      for (;;) {
        setTest(item.name, { status: 'running', attempts });
        const result = await runScriptTests({
          name: item.name,
          files: { 'settings.json': JSON.stringify(plugin.settings || {}, null, 2), [item.script]: current[item.script], [item.test]: current[item.test] },
        });
        if (result.passed || attempts >= MAX_FIXES) {
          setTest(item.name, { status: result.passed ? 'passed' : 'failed', testsRun: result.testsRun, output: result.output, attempts });
          recordAssistantEvent('plugin_builder_tests', { passed: result.passed, testsRun: result.testsRun, fixes: attempts });
          break;
        }
        attempts += 1;
        setTest(item.name, { status: 'fixing', attempts, output: result.output });
        // A fix that errors (a timeout, a busy model) gets one more try before the page gives up.
        let fix = null;
        for (let request = 0; request < 2 && !fix; request += 1) {
          try {
            fix = await pluginBuilderRequest({
              stage: 'fix', ...base(), blueprint: blueprintOf(plugin), path: item.script, script: current[item.script], test: current[item.test], output: result.output,
            });
          } catch {
            /* try once more */
          }
        }
        if (!fix) {
          setTest(item.name, { status: 'failed', testsRun: result.testsRun, output: result.output, attempts });
          break;
        }
        current = { ...current, [fix.path]: fix.content };
        setFile(fix.path, { status: 'done', content: fix.content });
      }
    }
  }

  // Every script is tested at once; Python runs them one at a time, but the
  // fixes, which take the longest, overlap.
  async function testScripts(plugin, files) {
    const scripts = pluginScripts(plugin);
    scripts.forEach((item) => setTest(item.name, { status: 'waiting', attempts: 0, output: '', testsRun: 0 }));
    await Promise.all(scripts.map((item) => testScript(plugin, item, files)));
  }

  // Every file is written at once, and each script's tests start as soon as
  // the script and its test file are both written, not when the last file is.
  async function writeAll(plugin, { change, previousFiles } = {}) {
    const writes = plugin.plan.map((item) => writeFile(plugin, item.path, change ? {
      change,
      previousContent: previousFiles?.[item.path] || undefined,
    } : {}));
    const written = Object.fromEntries(plugin.plan.map((item, index) => [item.path, writes[index]]));
    const scripts = pluginScripts(plugin);
    scripts.forEach((item) => setTest(item.name, { status: 'waiting', attempts: 0, output: '', testsRun: 0 }));
    const tests = scripts.map(async (item) => {
      const [script, test] = await Promise.all([written[item.script], written[item.test]]);
      return testScript(plugin, item, { [item.script]: script, [item.test]: test });
    });
    const contents = await Promise.all(writes);
    recordAssistantEvent('plugin_builder_files', { written: contents.filter(Boolean).length, failed: contents.filter((content) => !content).length, output: plugin.output });
    await Promise.all(tests);
  }

  function startPlugin(blueprint) {
    const plugin = { ...blueprint, files: {} };
    setState((current) => ({ ...current, timing: { ...current.timing, phase: 'files' } }));
    if (pluginScripts(plugin).length) warmPython();
    update({ plugin, fileStatus: Object.fromEntries(plugin.plan.map((item) => [item.path, 'writing'])), step: 'plugin' });
    recordAssistantEvent('plugin_builder_blueprint', { cadence: plugin.cadence, output: plugin.output, fileCount: plugin.plan.length });
    return plugin;
  }

  const build = () => {
    startClock('design');
    return run({ stage: 'blueprint', ...base(), ...withFiles() }, (blueprint) => writeAll(startPlugin(blueprint)));
  };

  const refine = (change, onDone) => {
    const previous = state.plugin;
    startClock('design');
    return run({ stage: 'blueprint', ...base(), ...withFiles(), previous: blueprintOf(previous), change }, (blueprint) => {
      onDone();
      return writeAll(startPlugin(blueprint), { change, previousFiles: previous.files });
    });
  };

  async function retry(path) {
    startClock('files');
    const content = await writeFile(state.plugin, path);
    const latest = stateRef.current.plugin;
    if (!content || !latest) return;
    const files = { ...latest.files, [path]: content };
    if (latest.plan.every((item) => files[item.path])) await testScripts(latest, files);
  }

  const runTests = () => {
    startClock('tests');
    return testScripts(state.plugin, state.plugin.files);
  };

  return (
    <div className={cn('grid gap-5 lg:grid-cols-[minmax(0,1fr)_232px] xl:gap-7',
      plugin && !editing && 'xl:grid-cols-[minmax(0,1fr)_288px]')}>
      <div className="min-w-0">
        <fieldset className="mb-5 min-w-0">
          <legend className="mb-2 text-sm font-semibold text-ac-dark">How would you like to start?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {START_PATHS.map(({ value, label, description, icon: Icon }) => (
              <label key={value} className="relative min-w-0 cursor-pointer">
                <input
                  type="radio"
                  name={`start-path-${platform}`}
                  value={value}
                  checked={mode === value}
                  onChange={() => {
                    update({ mode: value });
                    recordAssistantEvent('plugin_builder_start_path', { platform, path: value });
                  }}
                  className="peer sr-only"
                />
                <span className="flex h-full items-start gap-2.5 rounded-xl border border-ac-light-gray bg-white p-3 transition-colors hover:border-ac-coral peer-checked:border-ac-coral peer-checked:bg-ac-coral/10 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ac-coral">
                  <Icon size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-ac-coral-dark" />
                  <span>
                    <span className="block text-sm font-semibold text-ac-dark">{label}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-ac-dark-secondary">{description}</span>
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <section
          ref={stageRef}
          tabIndex={-1}
          aria-label={steps.find((step) => step.id === stage)?.label}
          className="scroll-mt-32 outline-none lg:scroll-mt-24"
        >
          {/* Keep both paths mounted so drafts and file work survive switching. */}
          <div hidden={!editing}>
            <EditSkill platform={platform} phase={editPhase} setPhase={setEditPhase} onBusyChange={setEditBusy} />
          </div>
          <div hidden={editing}>
            <div hidden={state.step !== 'describe'}>
              <DescribeStep platform={platform} state={state} update={update} busy={busy} error={error} onSubmit={() => checkFit()} />
            </div>
            {state.step === 'fit' && state.scope && (
              <FitStep
                platform={platform}
                state={state}
                update={update}
                busy={busy}
                error={error}
                onBuild={build}
                onBack={() => returnToStep('describe')}
                onUseAlternative={() => checkFit(state.scope.alternative)}
              />
            )}
            {plugin && (
              <PluginStep
                platform={platform}
                state={state}
                active={active && !editing}
                busy={busy}
                error={error}
                testing={testing}
                writing={writing}
                validation={validation}
                onRefine={refine}
                onRetry={retry}
                onRebuild={build}
                onReset={() => { setError(''); setState(EMPTY); }}
                onSampleRequestChange={(sampleRequest) => update({ sampleRequest })}
              />
            )}
          </div>
        </section>
      </div>
      <div className="contents lg:sticky lg:top-24 lg:flex lg:max-h-[calc(100dvh-7rem)] lg:min-w-0 lg:flex-col lg:gap-4 lg:self-start">
        <Stepper steps={steps} current={stage} onBack={returnToStep} busy={navigationBusy} />
        {plugin && (
          <PluginSidebar platform={platform} plugin={plugin} hidden={editing} busy={busy} writing={writing} validation={validation} onRunTests={runTests} />
        )}
      </div>
    </div>
  );
}

const PLATFORM_OPTIONS = [
  {
    value: 'claude',
    label: 'Claude',
    description: 'Plugin ZIP for the Claude app and Claude Code',
    logo: claudeLogo,
  },
  {
    value: 'chatgpt',
    label: 'ChatGPT',
    description: 'Skill ZIP for ChatGPT with Backstory connected',
    logo: chatGptLogo,
  },
];

function PlatformSelector({ value, onChange, onLibrary }) {
  const libraryActive = value === 'library';
  return (
    <section className="mb-7 overflow-hidden rounded-2xl border border-ac-light-gray bg-white shadow-card" aria-labelledby="target-platform-heading">
      <div className="grid gap-5 p-5 lg:grid-cols-[minmax(210px,0.65fr)_minmax(0,1.5fr)_auto] lg:items-center lg:p-6">
        <div>
          <p className="font-mono text-[12px] font-semibold uppercase tracking-[0.1em] text-ac-coral-dark">Target platform</p>
          <h2 id="target-platform-heading" className="mt-1 font-display text-[21px] font-bold text-ac-dark">Where will people use it?</h2>
          <p className="mt-1 text-[14px] leading-6 text-ac-dark-secondary">Choose once; the builder handles the right package and install guide.</p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Choose Claude or ChatGPT">
          {PLATFORM_OPTIONS.map((option) => {
            const selected = value === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange(option.value)}
                className={cn(
                  'flex min-h-[92px] items-center gap-4 rounded-xl border p-4 text-left transition-colors',
                  selected ? 'border-ac-coral bg-ac-coral/10 shadow-sm' : 'border-ac-light-gray bg-ac-warm-white hover:border-ac-coral hover:bg-white',
                )}
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-ac-light-gray bg-white">
                  <img src={option.logo} alt="" aria-hidden="true" className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[16px] font-semibold text-ac-dark">{option.label}</span>
                    {selected && <Check size={16} className="shrink-0 text-ac-coral-dark" aria-hidden="true" />}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-5 text-ac-dark-secondary">{option.description}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="lg:border-l lg:border-ac-light-gray lg:pl-5">
          <button
            type="button"
            onClick={onLibrary}
            aria-current={libraryActive ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 py-2 text-[14px] font-semibold transition-colors',
              libraryActive ? 'border-ac-coral bg-ac-coral/10 text-ac-coral-dark' : 'border-ac-light-gray bg-white text-ac-dark hover:border-ac-coral',
            )}
          >
            <LibraryBig size={17} aria-hidden="true" /> Verified library ({SKILL_LIBRARY.length})
          </button>
        </div>
      </div>
      <div className="border-t border-ac-light-gray bg-ac-warm-white px-5 py-2.5 text-[12px] leading-5 text-ac-med-gray lg:px-6">
        Claude and ChatGPT logos are trademarks of their respective owners and identify the selected destination only.
      </div>
    </section>
  );
}

const VIEWS = [...PLATFORMS, 'library'];

export function SkillBuilder() {
  const [params, setParams] = useSearchParams();
  const view = VIEWS.includes(params.get('for')) ? params.get('for') : 'claude';
  const choose = (value) => setParams(value === 'claude' ? {} : { for: value }, { replace: true });
  return (
    <div className="container-page [&_textarea]:resize-none">
      <SectionHero
        eyebrow="Skill Builder"
        title="One builder for Claude and ChatGPT."
        subtitle="Choose where the skill will run, define the outcome, confirm the Backstory fit, then build and verify the right package — all in one guided flow."
        image="meeting-bg-05.jpg"
      />
      <PlatformSelector value={view} onChange={choose} onLibrary={() => choose('library')} />
      <div hidden={view !== 'library'}>
        <SkillLibrary />
      </div>
      {/* Both builders stay mounted, so switching the selector never stops an in-progress build. */}
      {PLATFORMS.map((value) => (
        <div key={value} hidden={view !== value}>
          <BuilderFlow platform={value} active={view === value} />
        </div>
      ))}
    </div>
  );
}
