import { describe, expect, it } from 'vitest';
import {
  excludeTransferredMembers,
  filterMembersEligibleForAssignments,
  isMemberEligibleForAssignments,
  getMeetingAssignmentMembers,
} from './assignment-member-eligibility';

describe('excludeTransferredMembers', () => {
  it('removes only members with an active transfer', () => {
    const result = excludeTransferredMembers([
      { id: 'active' },
      { id: 'transferred', activeTransfer: { id: 'transfer-id' } },
      { id: 'cancelled', activeTransfer: undefined },
    ]);

    expect(result.map(member => member.id)).toEqual(['active', 'cancelled']);
  });
});

describe('getMeetingAssignmentMembers', () => {
  const members = [
    { id: 'reader', spiritual_status: 'publicador', gender: 'M', approved_leitor_atalaia: true },
    { id: 'prayer', spiritual_status: 'publicador', gender: 'M', approved_oracao: true },
    { id: 'inactive', spiritual_status: 'inativo', gender: 'M', approved_leitor_atalaia: true },
    { id: 'transferred', spiritual_status: 'publicador', gender: 'M', approved_leitor_atalaia: true, activeTransfer: true },
    { id: 'student', spiritual_status: 'estudante', approved_demonstracao: true },
    { id: 'speaker', spiritual_status: 'publicador', approved_discurso_sala: true },
  ];

  it('checks approval for the slot as well as membership and scheduling restrictions', () => {
    expect(getMeetingAssignmentMembers(members, 'watchtower_reader_id', { weekend: true }).map(m => m.id)).toEqual(['reader']);
    expect(getMeetingAssignmentMembers(members, 'watchtower_reader_id', { weekend: true, unavailableIds: new Set(['reader']) })).toEqual([]);
    expect(getMeetingAssignmentMembers(members, 'closing_prayer_id').map(m => m.id)).toEqual(['prayer']);
  });

  it('distinguishes a ministry talk from a demonstration', () => {
    expect(getMeetingAssignmentMembers(members, 'student_id', { ministryTitle: 'Discurso' }).map(m => m.id)).toEqual(['speaker']);
    expect(getMeetingAssignmentMembers(members, 'assistant_id').map(m => m.id)).toEqual(['student']);
  });
});

describe('filterMembersEligibleForAssignments', () => {
  it('removes inactive and disassociated members', () => {
    const result = filterMembersEligibleForAssignments([
      { id: 'active', spiritual_status: 'publicador' },
      { id: 'inactive', spiritual_status: 'inativo' },
      { id: 'removed', spiritual_status: 'desassociado' },
    ]);
    expect(result.map(member => member.id)).toEqual(['active']);
  });

  it('resolves snake case, camel case, strings and null values consistently', () => {
    expect(isMemberEligibleForAssignments({ spiritualStatus: 'inativo' })).toBe(false);
    expect(isMemberEligibleForAssignments({ spiritual_status: 'desassociado' })).toBe(false);
    expect(isMemberEligibleForAssignments({ spiritualStatus: 'publicador' })).toBe(true);
    expect(isMemberEligibleForAssignments('inativo')).toBe(false);
    expect(isMemberEligibleForAssignments(null)).toBe(true);
  });

  it('filters objects that expose camel case status', () => {
    const result = filterMembersEligibleForAssignments([
      { id: 'active', spiritualStatus: 'publicador' },
      { id: 'inactive', spiritualStatus: 'inativo' },
    ]);

    expect(result.map(member => member.id)).toEqual(['active']);
  });
});
