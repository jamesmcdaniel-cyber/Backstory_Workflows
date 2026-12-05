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

export const outputFormat = (value) => OUTPUT_FORMATS.find((item) => item.value === value);

export function intakeAudience(state) {
  return String(state.audienceOther || state.audience || '').trim();
}

export function intakeHasData(state) {
  return Boolean(String(state.availableData || '').trim() || state.dataSources?.length);
}

export function intakeReady(state, mode = 'brief') {
  if (!state.outputFormat) return false;
  if (mode === 'guided') {
    return Boolean(
      intakeAudience(state)
      && String(state.goal || '').trim().length >= 8
      && intakeHasData(state)
      && String(state.skillActions || '').trim().length >= 8,
    );
  }
  return String(state.useCase || '').trim().length >= 12;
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

export function composeSkillUseCase(state, mode = 'brief') {
  const format = outputFormat(state.outputFormat);
  const data = [
    ...(state.dataSources || []),
    String(state.availableData || '').trim(),
  ].filter(Boolean).join('; ');
  const output = [format?.label, String(state.outputNotes || '').trim()].filter(Boolean).join(' — ');
  const parts = mode === 'guided'
    ? [
      line('Who it is for', intakeAudience(state)),
      line('Desired outcome', state.goal),
      line('Challenges today', state.challenges),
      line('Data they can access', data),
      line('What the skill should do', state.skillActions),
      line('Desired output', output),
    ]
    : [
      String(state.useCase || '').trim(),
      line('Who it is for', intakeAudience(state)),
      line('Desired output', output),
    ];
  return parts.filter(Boolean).join('\n').slice(0, 2000);
}
