export interface FieldServiceSaturday {
  label: string;
}

export function getSaturdaysForMonth(monthIndex: number, year: number): FieldServiceSaturday[] {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const saturdays: FieldServiceSaturday[] = [];

  for (let day = 1; day <= lastDay; day += 1) {
    const currentDate = new Date(year, monthIndex, day, 12);

    if (currentDate.getDay() !== 6) {
      continue;
    }

    saturdays.push({
      label: `Sábado ${String(day).padStart(2, '0')}/${String(monthIndex + 1).padStart(2, '0')}`,
    });
  }

  return saturdays;
}

export const FIELD_SERVICE_WEEKDAYS = [
  { category: 'Segunda-feira', time: '08:45', optional: false },
  { category: 'Terça-feira', time: '16:30', optional: false },
  { category: 'Quarta-feira', time: '08:45', optional: true },
  { category: 'Quinta-feira', time: '08:45', optional: true },
  { category: 'Sexta-feira', time: '08:45', optional: false },
] as const;

export type FieldServiceWeekday = (typeof FIELD_SERVICE_WEEKDAYS)[number];

export function buildFieldServiceWeekdayRow(day: FieldServiceWeekday, monthIndex: number, year: number) {
  return {
    month: monthIndex + 1,
    year,
    weekday: day.category,
    time: day.time,
    responsible: 'A definir',
    location: 'Salão do Reino',
    category: day.category,
  };
}
