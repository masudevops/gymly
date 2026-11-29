import { checkIn, insights, weeklyRate } from './adaptive';
import { sampleDay } from './meals';

const NOW = new Date('2026-11-28T12:00:00');
const series = (start: number, perDay: number, days = 28, every = 3) =>
  Array.from({ length: Math.floor(days / every) + 1 }, (_, i) => {
    const d = new Date(NOW);
    d.setDate(d.getDate() - days + i * every);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { day, value: start + perDay * i * every };
  });

describe('weeklyRate', () => {
  it('fits the slope over the last four weeks', () => {
    const r = weeklyRate(series(90, -0.1), NOW)!;
    expect(r.kgPerWeek).toBeCloseTo(-0.7, 1);
    expect(r.pctPerWeek).toBeCloseTo(-0.79, 1);
  });

  it('needs about three weeks and six weigh-ins', () => {
    expect(weeklyRate(series(90, -0.1, 14), NOW)).toBeNull();
    expect(weeklyRate(series(90, -0.1, 28, 7), NOW)).toBeNull(); // 5 entries
  });
});

describe('checkIn', () => {
  const rate = (pct: number) => ({ kgPerWeek: pct * 0.8, pctPerWeek: pct, days: 28, entries: 10 });

  it('keeps an on-track fat loss as is', () => {
    expect(checkIn('fat_loss', rate(-0.6), 0)).toMatchObject({ status: 'on_track', delta: 0 });
  });

  it('suggests eating a little less when fat loss stalls, and more when it is too fast', () => {
    expect(checkIn('fat_loss', rate(0), 0)).toMatchObject({ status: 'adjust', delta: -150 });
    expect(checkIn('fat_loss', rate(-1.4), 0)).toMatchObject({ status: 'adjust', delta: 150 });
  });

  it('moves muscle gain into its band', () => {
    expect(checkIn('muscle', rate(0), 0).delta).toBe(150);
    expect(checkIn('muscle', rate(0.9), 0).delta).toBe(-150);
  });

  it('waits two weeks after an accepted change before suggesting another', () => {
    expect(checkIn('fat_loss', rate(0), -150, 3)).toMatchObject({ status: 'wait', delta: 0 });
    expect(checkIn('fat_loss', rate(0), -150, 14)).toMatchObject({ status: 'adjust', delta: -150 });
  });

  it('never pushes the total adjustment past ±500', () => {
    expect(checkIn('fat_loss', rate(0.2), -400).delta).toBe(-100);
    expect(checkIn('fat_loss', rate(0.2), -500)).toMatchObject({ status: 'on_track', delta: 0 });
  });
});

describe('insights', () => {
  it('spots recomposition, consistency and stale logging', () => {
    const weights = [{ day: '2026-11-05', value: 80 }, { day: '2026-11-15', value: 80.2 }];
    const waists = [{ day: '2026-11-05', value: 88 }, { day: '2026-11-15', value: 86.5 }];
    const ids = insights({ goal: 'fat_loss', weights, waists, workoutsLast28: 15, plannedPerWeek: 4, now: NOW }).map((i) => i.id);
    expect(ids).toEqual(['recomp', 'consistency', 'log']);
  });

  it('phrases low consistency kindly', () => {
    const [c] = insights({ goal: 'strength', weights: [], waists: [], workoutsLast28: 6, plannedPerWeek: 4, now: NOW });
    expect(c.title).toBe('Room to build consistency');
  });
});

describe('sampleDay', () => {
  it('splits calories and protein across four meals', () => {
    const meals = sampleDay(2200, 160);
    expect(meals.map((m) => m.name)).toEqual(['Breakfast', 'Lunch', 'Snack', 'Dinner']);
    expect(meals.map((m) => m.kcal)).toEqual([550, 660, 330, 660]);
    expect(meals.map((m) => m.proteinG)).toEqual([40, 50, 25, 50]);
    expect(meals.every((m) => m.ideas.length >= 3)).toBe(true);
  });
});
