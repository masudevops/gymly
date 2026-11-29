import { bmiSeries, changeOver, weeklyAverages } from './body-trends';

// Saturday 28 Nov 2026: this week starts Mon 23 Nov, last week Mon 16 Nov.
const NOW = new Date('2026-11-28T12:00:00');

describe('weeklyAverages', () => {
  it('averages this week and last week separately', () => {
    const entries = [
      { day: '2026-11-15', value: 90 }, // two weeks ago: ignored
      { day: '2026-11-16', value: 84 },
      { day: '2026-11-20', value: 83 },
      { day: '2026-11-23', value: 82 },
      { day: '2026-11-27', value: 81 },
    ];
    expect(weeklyAverages(entries, NOW)).toEqual({ thisWeek: 81.5, lastWeek: 83.5, change: -2 });
  });

  it('returns nulls without entries', () => {
    expect(weeklyAverages([], NOW)).toEqual({ thisWeek: null, lastWeek: null, change: null });
  });
});

describe('changeOver', () => {
  it('compares the first and last entry in the window', () => {
    const entries = [{ day: '2026-10-01', value: 90 }, { day: '2026-11-05', value: 85 }, { day: '2026-11-27', value: 83 }];
    expect(changeOver(entries, 30, NOW)).toBe(-2);
    expect(changeOver(entries.slice(2), 30, NOW)).toBeNull();
  });
});

describe('bmiSeries', () => {
  it('maps weights to BMI at the current height', () => {
    expect(bmiSeries([{ day: '2026-11-27', value: 80 }], 180)).toEqual([{ day: '2026-11-27', value: 24.7 }]);
    expect(bmiSeries([{ day: '2026-11-27', value: 80 }], null)).toEqual([]);
  });
});
