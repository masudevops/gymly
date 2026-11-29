import {
  activityTargets,
  ageFrom,
  birthYearFor,
  bmi,
  bmiCategory,
  bmr,
  calorieTarget,
  cmToFtIn,
  ftInToCm,
  goalTimeline,
  macroTargets,
  recommendedTrainingDays,
  suggestedMilestone,
  tdee,
  validateBody,
} from './body';

const NOW = new Date('2026-11-28T12:00:00');

describe('age', () => {
  it('round-trips the age the user entered', () => {
    expect(ageFrom(birthYearFor(30, NOW), NOW)).toBe(30);
    expect(ageFrom(null, NOW)).toBeNull();
  });
});

describe('bmi', () => {
  it('computes kg/m² to one decimal', () => {
    expect(bmi(80, 180)).toBe(24.7);
    expect(bmi(100, 175)).toBe(32.7);
  });

  it('rejects missing or impossible input', () => {
    expect(bmi(null, 180)).toBeNull();
    expect(bmi(80, 50)).toBeNull();
    expect(bmi(5, 180)).toBeNull();
  });

  it('uses adult categories only for adults with a known age', () => {
    expect(bmiCategory(18.4, 30)).toBe('underweight');
    expect(bmiCategory(18.5, 30)).toBe('healthy');
    expect(bmiCategory(24.9, 30)).toBe('healthy');
    expect(bmiCategory(25, 30)).toBe('overweight');
    expect(bmiCategory(30, 30)).toBe('obese');
    expect(bmiCategory(24, 16)).toBeNull();
    expect(bmiCategory(24, null)).toBeNull();
  });
});

describe('bmr and tdee', () => {
  it('matches Mifflin-St Jeor', () => {
    // 10×80 + 6.25×180 − 5×30 = 1775; +5 male, −161 female, −78 midpoint.
    expect(bmr({ weightKg: 80, heightCm: 180, age: 30, sex: 'male' })).toBe(1780);
    expect(bmr({ weightKg: 80, heightCm: 180, age: 30, sex: 'female' })).toBe(1614);
    expect(bmr({ weightKg: 80, heightCm: 180, age: 30, sex: 'unspecified' })).toBe(1697);
  });

  it('returns null for minors and missing data rather than guessing', () => {
    expect(bmr({ weightKg: 60, heightCm: 170, age: 16, sex: 'male' })).toBeNull();
    expect(bmr({ weightKg: 80, heightCm: 180, age: null, sex: 'male' })).toBeNull();
    expect(bmr({ weightKg: 80, heightCm: 180, age: 30, sex: null })).toBeNull();
  });

  it('applies the activity factor', () => {
    expect(tdee(1780, 'moderate')).toBeCloseTo(2759);
    expect(tdee(1780, null)).toBeNull();
    expect(tdee(null, 'light')).toBeNull();
  });
});

describe('calorieTarget', () => {
  it('uses a capped, moderate deficit for fat loss', () => {
    expect(calorieTarget(2760, 1780, 'fat_loss')).toMatchObject({ kcal: 2260, maintenance: 2760, change: -500 });
    expect(calorieTarget(2000, 1500, 'fat_loss')).toMatchObject({ kcal: 1600, change: -400 }); // 20%
  });

  it('never goes below BMR', () => {
    expect(calorieTarget(1500, 1400, 'fat_loss')?.kcal).toBe(1400);
  });

  it('uses a small deficit for recomposition and a small surplus for muscle', () => {
    expect(calorieTarget(2760, 1780, 'recomposition')?.change).toBe(-280);
    expect(calorieTarget(3200, 1900, 'recomposition')?.change).toBe(-300);
    expect(calorieTarget(2760, 1780, 'muscle')?.change).toBe(280);
    expect(calorieTarget(3500, 2000, 'muscle')?.change).toBe(300);
  });

  it('applies an accepted adjustment within safe bounds', () => {
    expect(calorieTarget(2760, 1780, 'fat_loss', -150)).toMatchObject({ kcal: 2110, adjustment: -150 });
    // Floor: never below BMR or 75% of maintenance.
    expect(calorieTarget(2000, 1500, 'fat_loss', -500)).toMatchObject({ kcal: 1500, adjustment: -100 });
    // Ceiling: at most 120% of maintenance.
    expect(calorieTarget(2500, 1700, 'muscle', 500)?.kcal).toBe(3000);
  });

  it('holds maintenance for strength and general fitness', () => {
    expect(calorieTarget(2760, 1780, 'strength')?.change).toBe(0);
    expect(calorieTarget(2760, 1780, 'general_fitness')?.change).toBe(0);
    expect(calorieTarget(null, 1780, 'muscle')).toBeNull();
  });
});

describe('macroTargets', () => {
  it('sets protein by body weight and splits the rest', () => {
    const m = macroTargets(2760, 80, 180, 'muscle');
    expect(m.proteinG).toBe(130); // 1.6 × 80 = 128
    expect(m.fatG).toBe(85); // 27.5% of 2760 / 9 ≈ 84
    expect(m.carbsG).toBe(370); // (2760 − 512 − 759) / 4 ≈ 372
  });

  it('raises protein in a deficit and caps the reference weight for heavy bodies', () => {
    expect(macroTargets(2260, 80, 180, 'fat_loss').proteinG).toBe(160);
    // BMI-27 weight at 175 cm ≈ 82.7 kg, so a 130 kg body gets 2.0 × 82.7 ≈ 165 g, not 260 g.
    expect(macroTargets(2500, 130, 175, 'fat_loss').proteinG).toBe(165);
  });

  it('keeps every macro non-negative', () => {
    const m = macroTargets(900, 80, 180, 'fat_loss');
    expect(m.carbsG).toBeGreaterThanOrEqual(0);
    expect(m.fatG).toBeGreaterThanOrEqual(0);
  });
});

describe('goals and timelines', () => {
  it('suggests modest milestones only for weight-focused goals', () => {
    expect(suggestedMilestone(90, 'fat_loss')).toBe(85.5);
    expect(suggestedMilestone(70, 'muscle')).toBe(72);
    expect(suggestedMilestone(80, 'strength')).toBeNull();
    expect(suggestedMilestone(null, 'fat_loss')).toBeNull();
  });

  it('projects a range of weeks at sustainable rates', () => {
    expect(goalTimeline(100, 90)).toEqual({ direction: 'lose', weeks: [10, 20] });
    expect(goalTimeline(70, 73)).toEqual({ direction: 'gain', weeks: [12, 20] });
    expect(goalTimeline(80, 80.2)).toEqual({ direction: 'at_target', weeks: null });
    expect(goalTimeline(80, null)).toBeNull();
  });

  it('recommends activity and training frequency', () => {
    expect(activityTargets('fat_loss').steps).toEqual([8000, 10000]);
    expect(activityTargets('strength').weeklyMinutes).toEqual([150, 300]);
    expect(recommendedTrainingDays('beginner')).toEqual([2, 4]);
    expect(recommendedTrainingDays('advanced')).toEqual([4, 6]);
  });
});

describe('validation and units', () => {
  it('flags out-of-range input and allows blanks', () => {
    expect(validateBody({ age: 12, heightCm: 90, weightKg: 500, targetKg: 10 })).toEqual({
      age: expect.any(String),
      heightCm: expect.any(String),
      weightKg: expect.any(String),
      targetKg: expect.any(String),
    });
    expect(validateBody({ age: null, heightCm: null, weightKg: null })).toEqual({});
    expect(validateBody({ age: 30, heightCm: 180, weightKg: 80, targetKg: 75 })).toEqual({});
  });

  it('converts feet and inches', () => {
    expect(ftInToCm(5, 11)).toBe(180.3);
    expect(cmToFtIn(180)).toEqual({ ft: 5, inch: 11 });
  });
});
