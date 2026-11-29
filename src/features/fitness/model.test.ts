import { fitnessSummary, goalProgress, type ProfileFitness } from './model';

const NOW = new Date('2026-11-28T12:00:00');
const base: ProfileFitness = {
  goal: 'fat_loss',
  experience: 'intermediate',
  training_days: 4,
  birth_year: 1996, // 30
  sex: 'male',
  height_cm: '180.0', // numerics arrive as strings from PostgREST
  activity_level: 'moderate',
  target_weight_kg: '75.00',
  goal_start_weight_kg: '84.00',
};

describe('fitnessSummary', () => {
  it('derives every estimate from the profile and latest weigh-in', () => {
    const s = fitnessSummary(base, 80, NOW);
    expect(s).toMatchObject({ age: 30, bmi: 24.7, bmiCategory: 'healthy', bmr: 1780, changeKg: -4, targetKg: 75, weightFocused: true, missing: [] });
    expect(s.calories).toMatchObject({ kcal: 2260, maintenance: 2760 });
    expect(s.macros?.proteinG).toBe(160);
    expect(s.timeline).toEqual({ direction: 'lose', weeks: [7, 13] });
  });

  it('lists what is missing and skips calories until it is there', () => {
    const s = fitnessSummary({ ...base, birth_year: null, activity_level: null }, null, NOW);
    expect(s.missing).toEqual(['age', 'weight', 'activity level']);
    expect(s.calories).toBeNull();
    expect(s.bmi).toBeNull();
  });

  it('withholds adult categories and calorie targets for minors', () => {
    const s = fitnessSummary({ ...base, birth_year: 2010 }, 60, NOW);
    expect(s.minor).toBe(true);
    expect(s.bmi).not.toBeNull();
    expect(s.bmiCategory).toBeNull();
    expect(s.calories).toBeNull();
    expect(s.macros).toBeNull();
  });

  it('starts from the current weight when no start snapshot exists', () => {
    expect(fitnessSummary({ ...base, goal_start_weight_kg: null }, 80, NOW).changeKg).toBe(0);
  });
});

describe('goalProgress', () => {
  it('works for loss and gain, clamped to 0..1', () => {
    expect(goalProgress(90, 85, 80)).toBe(0.5);
    expect(goalProgress(70, 71, 74)).toBe(0.25);
    expect(goalProgress(90, 92, 80)).toBe(0);
    expect(goalProgress(90, 78, 80)).toBe(1);
    expect(goalProgress(90, 85, null)).toBeNull();
  });
});
