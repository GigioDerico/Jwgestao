import { beforeEach, describe, expect, it, vi } from 'vitest';

type QueryResult = { data: unknown; error: { message: string } | null };

const { from, queries } = vi.hoisted(() => {
  const queries: Array<{ table: string; operations: Array<[string, ...unknown[]]> }> = [];
  const from = vi.fn((table: string) => {
    const query = { table, operations: [] as Array<[string, ...unknown[]]> };
    queries.push(query);
    const builder: Record<string, unknown> = {};
    for (const method of ['select', 'eq']) {
      builder[method] = (...args: unknown[]) => {
        query.operations.push([method, ...args]);
        return builder;
      };
    }
    builder.maybeSingle = () => {
      query.operations.push(['maybeSingle']);
      return Promise.resolve({ data: { id: `${table}-1` }, error: null } satisfies QueryResult);
    };
    return builder;
  });
  return { from, queries };
});

vi.mock('./supabase', () => ({ supabase: { from, rpc: vi.fn() } }));
vi.mock('./offline-cache', () => ({
  readThroughCache: vi.fn(async (_key: string, loader: () => Promise<unknown>) => loader()),
}));

import { api } from './api';
import { getNextMeetingDate } from './meeting-calendar';

describe('assignment calendar API lookups', () => {
  beforeEach(() => {
    from.mockClear();
    queries.length = 0;
  });

  it('loads an audio/video assignment without nonexistent meeting relations', async () => {
    await api.getAudioVideoAssignmentById('audio-1');

    expect(queries).toEqual([{
      table: 'audio_video_assignments',
      operations: [
        ['select', '*'],
        ['eq', 'id', 'audio-1'],
        ['maybeSingle'],
      ],
    }]);
  });

  it('loads midweek and weekend meetings by exact date', async () => {
    await api.getMidweekMeetingByDate('2026-09-16');
    await api.getWeekendMeetingByDate('2026-09-20');

    expect(queries).toEqual([
      {
        table: 'midweek_meetings',
        operations: [
          ['select', '*'],
          ['eq', 'date', '2026-09-16'],
          ['maybeSingle'],
        ],
      },
      {
        table: 'weekend_meetings',
        operations: [
          ['select', '*'],
          ['eq', 'date', '2026-09-20'],
          ['maybeSingle'],
        ],
      },
    ]);
  });
});

describe('configured meeting days', () => {
  it('uses Wednesday and Saturday when the congregation has no saved days', async () => {
    vi.spyOn(api, 'getAppSetting').mockResolvedValue(null);

    const days = await api.getMeetingWeekdays();
    const today = new Date(2027, 0, 1, 12);

    expect(getNextMeetingDate(days.midweek, ['2027-01-06'], today)).toBe('2027-01-13');
    expect(getNextMeetingDate(days.weekend, [], today)).toBe('2027-01-02');
  });

  it('reads the current setting before generating only missing dates on those days', async () => {
    const getSetting = vi.spyOn(api, 'getAppSetting').mockResolvedValue('{"midweek":4,"weekend":0}');
    const existing = { date: '2027-01-03' } as Awaited<ReturnType<typeof api.getAudioVideoAssignments>>[number];
    vi.spyOn(api, 'getAudioVideoAssignments').mockResolvedValue([existing]);
    const create = vi.spyOn(api, 'createAudioVideoAssignment')
      .mockImplementation(async row => ({ ...existing, date: row.date }));

    const result = await api.ensureAudioVideoAssignmentsForMonth(0, 2027);

    expect(getSetting).toHaveBeenCalledWith('meeting_weekdays', { fresh: true });
    expect(result.createdCount).toBe(8);
    expect(create.mock.calls.map(([row]) => [row.date, row.weekday])).toEqual([
      ['2027-01-07', 'Quinta'],
      ['2027-01-10', 'Domingo'],
      ['2027-01-14', 'Quinta'],
      ['2027-01-17', 'Domingo'],
      ['2027-01-21', 'Quinta'],
      ['2027-01-24', 'Domingo'],
      ['2027-01-28', 'Quinta'],
      ['2027-01-31', 'Domingo'],
    ]);
  });

  it('saves both days together and rejects two meetings on the same day', async () => {
    const setSetting = vi.spyOn(api, 'setAppSetting').mockResolvedValue(undefined);

    await api.setMeetingWeekdays({ midweek: 3, weekend: 6 });
    await expect(api.setMeetingWeekdays({ midweek: 3, weekend: 3 })).rejects.toThrow('dias diferentes');

    expect(setSetting).toHaveBeenCalledExactlyOnceWith('meeting_weekdays', '{"midweek":3,"weekend":6}');
  });
});
