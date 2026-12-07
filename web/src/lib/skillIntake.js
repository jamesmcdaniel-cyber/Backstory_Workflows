export const OUTPUT_FORMATS = [
  { value: 'chat', label: 'Chat answer', description: 'A concise answer for one person or a few records.' },
  { value: 'brief', label: 'Brief or page', description: 'A reusable page with a summary, evidence and actions.' },
  { value: 'ranked', label: 'Ranked review', description: 'A prioritized list showing what needs attention first.' },
  { value: 'table', label: 'Table or scorecard', description: 'A scannable comparison across records or owners.' },
];

export const DATA_SOURCES = [
  'Accounts and opportunities',
  'CRM fields synced to Backstory',
  'Meetings and email activity',
  'People and engagement',
  'Company news',
];

export const MAX_SKILL_USE_CASE = 4000;

export const outputFormat = (value) => OUTPUT_FORMATS.find((item) => item.value === value);

export function intakeAudience(state) {
  return String(state.audienceOther || state.audience || '').trim();
}

export function intakeHasData(state) {
  return Boolean(String(state.availableData || '').trim() || state.dataSources?.length);
}

export function intakeReady(state, step = 'delivery') {
  const hasDescription = String(state.useCase || '').trim().length >= 12;
  const hasOutcome = Boolean(intakeAudience(state) && String(state.goal || '').trim().length >= 8);
  if (step === 'outcome') return hasDescription || hasOutcome;
  const hasScope = hasDescription || (hasOutcome && intakeHasData(state) && String(state.skillActions || '').trim().length >= 8);
  return hasScope && (step === 'data' || Boolean(outputFormat(state.outputFormat)));
}

export function preserveFitAnswers(previousQuestions = [], previousAnswers, nextQuestions) {
  const questionKey = (item) => item.question.trim().toLowerCase();
  const answersByQuestion = new Map(previousQuestions.map((item, index) => [
    questionKey(item), previousAnswers[index],
  ]));
  const answers = {};
  nextQuestions.forEach((item, index) => {
    const answer = answersByQuestion.get(questionKey(item));
    if (answer) answers[index] = answer;
  });
  return answers;
}

const line = (label, value) => {
  const clean = String(value || '').trim();
  return clean ? `${label}: ${clean}` : '';
};

export function composeSkillUseCase(state) {
  const format = outputFormat(state.outputFormat);
  const data = [
    ...(state.dataSources || []),
    String(state.availableData || '').trim(),
  ].filter(Boolean).join('; ');
  const output = [format?.label, String(state.outputNotes || '').trim()].filter(Boolean).join(' — ');
  return [
    String(state.useCase || '').trim(),
    line('Who it is for', intakeAudience(state)),
    line('Desired outcome', state.goal),
    line('Challenges today', state.challenges),
    line('Data they can access', data),
    line('What the skill should do', state.skillActions),
    line('Desired output', output),
  ].filter(Boolean).join('\n');
}
