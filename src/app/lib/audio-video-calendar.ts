import { formatMeetingDate, MEETING_WEEKDAYS, type MeetingWeekdays } from './meeting-calendar';

export interface AudioVideoMeetingDate {
  date: string;
  weekday: string;
}

export function getMeetingDatesForMonth(monthIndex: number, year: number, days: MeetingWeekdays): AudioVideoMeetingDate[] {
  return getAudioVideoDatesForWeekdays(monthIndex, year, [days.midweek, days.weekend]);
}

export function getAudioVideoDatesForWeekdays(monthIndex: number, year: number, days: number[]): AudioVideoMeetingDate[] {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const dates: AudioVideoMeetingDate[] = [];

  for (let day = 1; day <= lastDay; day += 1) {
    const currentDate = new Date(year, monthIndex, day, 12);
    const weekday = currentDate.getDay();

    if (!days.includes(weekday)) {
      continue;
    }

    dates.push({
      date: formatMeetingDate(currentDate),
      weekday: MEETING_WEEKDAYS[weekday],
    });
  }

  return dates;
}
