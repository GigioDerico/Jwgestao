export const RESTRICTED_ASSIGNMENT_STATUSES = ['inativo', 'desassociado'] as const;

type MemberStatusLike = {
  spiritual_status?: string | null;
  spiritualStatus?: string | null;
  activeTransfer?: unknown;
};

function resolveMemberStatus(
  value: MemberStatusLike | string | null | undefined,
): string | null {
  if (typeof value === 'string') {
    return value;
  }

  return value?.spiritual_status ?? value?.spiritualStatus ?? null;
}

export function isMemberEligibleForAssignments(
  memberOrStatus: MemberStatusLike | string | null | undefined,
): boolean {
  if (typeof memberOrStatus === 'object' && memberOrStatus?.activeTransfer) {
    return false;
  }

  const status = resolveMemberStatus(memberOrStatus);

  if (!status) {
    return true;
  }

  return !RESTRICTED_ASSIGNMENT_STATUSES.includes(
    status as (typeof RESTRICTED_ASSIGNMENT_STATUSES)[number],
  );
}

export function excludeTransferredMembers<T extends { activeTransfer?: unknown }>(
  members: T[],
): T[] {
  return members.filter(member => !member.activeTransfer);
}

export function filterMembersEligibleForAssignments<T extends MemberStatusLike>(
  members: T[],
): T[] {
  return members.filter(isMemberEligibleForAssignments);
}

const meetingApprovals = {
  president_id: 'approved_presidente_reuniao',
  opening_prayer_id: 'approved_oracao',
  closing_prayer_id: 'approved_oracao',
  treasure_talk_speaker_id: 'approved_discurso_sala',
  treasure_gems_speaker_id: 'approved_discurso_sala',
  treasure_reading_student_id: 'approved_leitura_biblica',
  cbs_conductor_id: 'approved_estudo_biblico',
  cbs_reader_id: 'approved_leitor_estudo_biblico',
  watchtower_conductor_id: 'approved_presidente_reuniao',
  watchtower_reader_id: 'approved_leitor_atalaia',
  speaker_id: 'approved_discurso_sala',
  student_id: 'approved_demonstracao',
  assistant_id: 'approved_demonstracao',
} as const;

type MeetingMember = MemberStatusLike
  & { id: string; gender?: string | null }
  & Partial<Record<(typeof meetingApprovals)[keyof typeof meetingApprovals], boolean | null>>;

export function getMeetingAssignmentMembers<T extends MeetingMember>(
  members: T[],
  column: string,
  { weekend = false, ministryTitle, unavailableIds }: {
    weekend?: boolean;
    ministryTitle?: string;
    unavailableIds?: ReadonlySet<string>;
  } = {},
): T[] {
  const approval = column === 'student_id' && ministryTitle?.trim().toLowerCase() === 'discurso'
    ? 'approved_discurso_sala'
    : meetingApprovals[column as keyof typeof meetingApprovals];

  return members.filter(member =>
    isMemberEligibleForAssignments(member)
    && (!approval || member[approval] === true)
    && (!weekend || member.gender === 'M')
    && (!weekend || column !== 'president_id'
      || ['anciao', 'servo_ministerial'].includes(resolveMemberStatus(member) ?? ''))
    && !unavailableIds?.has(member.id),
  );
}
