import { describe, expect, it } from 'vitest';
import { composeSkillUseCase, intakeReady, preserveFitAnswers } from '../skillIntake.js';

describe('skill intake', () => {
  it('requires only the guided essentials', () => {
    const state = { audience: 'Sales leader', goal: 'Reduce renewal surprises', dataSources: ['Accounts and opportunities'], skillActions: 'Rank renewal risk and recommend actions', outputFormat: 'ranked' };
    expect(intakeReady(state)).toBe(true);
    expect(intakeReady({ ...state, goal: '' })).toBe(false);
    expect(intakeReady({ ...state, dataSources: [] })).toBe(false);
  });

  it('checks each survey step without requiring answers from later steps', () => {
    const outcome = { audience: 'Sales manager', goal: 'Find stalled renewals' };
    expect(intakeReady(outcome, 'outcome')).toBe(true);
    expect(intakeReady(outcome, 'data')).toBe(false);
    const scope = { ...outcome, dataSources: ['Accounts and opportunities'], skillActions: 'Rank stalled renewals' };
    expect(intakeReady(scope, 'data')).toBe(true);
    expect(intakeReady(scope, 'delivery')).toBe(false);
    expect(intakeReady({ ...scope, outputFormat: 'table' }, 'delivery')).toBe(true);
    expect(intakeReady({ useCase: 'Describe the stalled renewals for account managers.' }, 'data')).toBe(true);
  });

  it('turns guided answers into one outcome-first use case', () => {
    const result = composeSkillUseCase({
      audienceOther: 'Regional sales directors',
      goal: 'Focus coaching time on deals that need intervention',
      challenges: 'Managers review inconsistent reports',
      dataSources: ['Accounts and opportunities', 'Meetings and email activity'],
      availableData: 'Region__c and Segment__c are mapped',
      skillActions: 'Prioritize deals and explain each risk with dated evidence',
      outputFormat: 'table',
      outputNotes: 'Group by region, then show owner and next action',
    });
    expect(result).toContain('Who it is for: Regional sales directors');
    expect(result).toContain('Desired outcome: Focus coaching time');
    expect(result).toContain('Data they can access: Accounts and opportunities; Meetings and email activity; Region__c');
    expect(result).toContain('Desired output: Table or scorecard — Group by region');
  });

  it('uses the written outcome with optional guided details and requires an output format', () => {
    const state = { useCase: 'Help managers prepare for weekly pipeline reviews.', audience: 'Sales manager', availableData: 'Open opportunities', outputFormat: 'brief', outputNotes: 'Put actions first.' };
    expect(intakeReady(state)).toBe(true);
    expect(intakeReady({ ...state, outputFormat: '' })).toBe(false);
    const result = composeSkillUseCase(state);
    expect(result.startsWith(state.useCase)).toBe(true);
    expect(result).toContain('Data they can access: Open opportunities');
    expect(result).toContain('Desired output: Brief or page — Put actions first.');
  });

  it('preserves answers by question when a revised fit check reorders its questions', () => {
    const previous = [
      { question: 'Which region?' },
      { question: 'How many deals?' },
      { question: 'Which owner?' },
    ];
    const next = [
      { question: 'How many deals?' },
      { question: 'Which segment?' },
      { question: 'Which region?' },
    ];
    expect(preserveFitAnswers(previous, { 0: 'West', 1: '40', 2: 'All' }, next))
      .toEqual({ 0: '40', 2: 'West' });
  });
});
