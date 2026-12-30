import type { AudioVideoAssignment } from '../types';
import type { CreateAudioVideoAssignmentInput } from './api';
import { getAudioVideoDatesForWeekdays, getMeetingDatesForMonth } from './audio-video-calendar';
import { MEETING_WEEKDAYS, type MeetingWeekdays } from './meeting-calendar';

const ROLES = [
  ['sound', 'soundMemberId', 'sound', 'sound_member_id', 'approved_sound'],
  ['image', 'imageMemberId', 'image', 'image_member_id', 'approved_image'],
  ['stage', 'stageMemberId', 'stage', 'stage_member_id', 'approved_stage'],
  ['rovingMic1', 'rovingMic1MemberId', 'roving_mic_1', 'roving_mic_1_member_id', 'approved_roving_mic'],
  ['rovingMic2', 'rovingMic2MemberId', 'roving_mic_2', 'roving_mic_2_member_id', 'approved_roving_mic'],
] as const;

type Approval = (typeof ROLES)[number][4] | 'approved_indicadores';

export type AudioVideoMemberOption = {
  id: string;
  full_name: string;
} & Partial<Record<Approval, boolean | null>>;

export function getPreviousAudioVideoAssignmentsByDate(
  monthIndex: number,
  year: number,
  weekdays: MeetingWeekdays,
  previousAssignments: AudioVideoAssignment[],
) {
  const previousMonth = new Date(year, monthIndex - 1, 1, 12);
  const previousByDate = new Map(previousAssignments.map(assignment => [assignment.date, assignment]));
  const currentDates = getMeetingDatesForMonth(monthIndex, year, weekdays);
  const sources = new Map<string, AudioVideoAssignment>();

  // Older scales used Thursday and Sunday before the days became configurable.
  for (const [currentDay, legacyDay, otherDay] of [
    [weekdays.midweek, 4, weekdays.weekend],
    [weekdays.weekend, 0, weekdays.midweek],
  ]) {
    const previousDatesFor = (day: number) => getAudioVideoDatesForWeekdays(
      previousMonth.getMonth(), previousMonth.getFullYear(), [day],
    );
    const matchingDates = previousDatesFor(currentDay);
    const previousDates = legacyDay !== otherDay && !matchingDates.some(({ date }) => {
      const row = previousByDate.get(date);
      return row && (row.attendants.length > 0 || ROLES.some(([role]) => row[role] && row[role] !== 'A definir'));
    })
      ? previousDatesFor(legacyDay)
      : matchingDates;
    currentDates.filter(({ weekday }) => weekday === MEETING_WEEKDAYS[currentDay]).forEach(({ date }, index) => {
      const sourceDate = previousDates[index];
      const source = sourceDate && previousByDate.get(sourceDate.date);
      if (source) sources.set(date, source);
    });
  }

  return sources;
}

export function buildAudioVideoCopy(
  source: AudioVideoAssignment,
  target: AudioVideoAssignment | undefined,
  members: AudioVideoMemberOption[],
): Partial<CreateAudioVideoAssignmentInput> {
  const usedNames = new Set(target?.attendants ?? []);
  const usedIds = new Set(target?.attendantsMemberIds ?? []);
  for (const [role, idField] of ROLES) {
    const name = target?.[role];
    const id = target?.[idField];
    if (name && name !== 'A definir') usedNames.add(name);
    if (id) usedIds.add(id);
  }

  function takeMember(name: string, id: string | null | undefined, approval: Approval) {
    if (!name || name === 'A definir') return undefined;
    const matches = id
      ? members.filter(member => member.id === id)
      : members.filter(member => member.full_name === name);
    const [member] = matches;
    if (matches.length !== 1 || !member[approval] || usedIds.has(member.id) || usedNames.has(member.full_name)) {
      return undefined;
    }
    usedIds.add(member.id);
    usedNames.add(member.full_name);
    return member;
  }

  const copy: Partial<CreateAudioVideoAssignmentInput> = {};
  for (const [role, idField, column, idColumn, approval] of ROLES) {
    const assigned = target?.[role];
    if (target?.[idField] || (assigned && assigned !== 'A definir')) continue;
    const member = takeMember(source[role], source[idField], approval);
    if (member) {
      copy[column] = member.full_name;
      copy[idColumn] = member.id;
    }
  }

  if (!target?.attendants.length && !target?.attendantsMemberIds?.length) {
    const attendants = source.attendants
      .map((name, index) => takeMember(name, source.attendantsMemberIds?.[index], 'approved_indicadores'))
      .filter(member => member !== undefined);
    if (attendants.length > 0) {
      copy.attendants = attendants.map(member => member.full_name);
      copy.attendants_member_ids = attendants.map(member => member.id);
    }
  }

  return copy;
}
