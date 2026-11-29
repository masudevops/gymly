import { defaultDays, formatTime, fromMinutes, scheduleLabel, toMinutes } from './model';

describe('reminder schedule', () => {
  it('spreads default days by training frequency', () => {
    expect(defaultDays(3)).toEqual([1, 3, 5]);
    expect(defaultDays(null)).toEqual([1, 3, 5]);
    expect(defaultDays(9)).toHaveLength(7);
  });

  it('formats times and schedules', () => {
    expect(formatTime('18:00:00')).toBe('6:00 PM');
    expect(formatTime('00:30')).toBe('12:30 AM');
    expect(fromMinutes(toMinutes('07:30:00') + 30)).toBe('08:00');
    expect(scheduleLabel([5, 1, 3], '18:00')).toBe('Mon, Wed, Fri at 6:00 PM');
    expect(scheduleLabel([1, 2, 3, 4, 5], '07:00')).toBe('Weekdays at 7:00 AM');
    expect(scheduleLabel([1, 2, 3, 4, 5, 6, 7], '12:00')).toBe('Every day at 12:00 PM');
  });
});
