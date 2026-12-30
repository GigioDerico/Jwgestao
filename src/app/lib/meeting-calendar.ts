export const MEETING_WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const;

export interface MeetingWeekdays {
  midweek: number;
  weekend: number;
}

export const DEFAULT_MEETING_WEEKDAYS: MeetingWeekdays = { midweek: 3, weekend: 6 };

export function validateMeetingWeekdays(days: MeetingWeekdays) {
  if (![days?.midweek, days?.weekend].every(day => Number.isInteger(day) && day >= 0 && day < MEETING_WEEKDAYS.length)) {
    throw new Error('Selecione dias válidos para as reuniões.');
  }
  if (days.midweek === days.weekend) {
    throw new Error('Selecione dias diferentes para as duas reuniões.');
  }
  return days;
}

export function formatMeetingDate(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function getNextMeetingDate(weekday: number, scheduledDates: string[], today = new Date()) {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const scheduled = new Set(scheduledDates);
  date.setDate(date.getDate() + (weekday - date.getDay() + 7) % 7);
  while (scheduled.has(formatMeetingDate(date))) {
    date.setDate(date.getDate() + 7);
  }
  return formatMeetingDate(date);
}
