import { recommendTarget, suggestsUpdate, type TargetInput } from './target';

const base: TargetInput = { goal: 'fat_loss', age: 30, heightCm: 180, weightKg: 90, experience: 'beginner' };

describe('recommendTarget: eligibility', () => {
  it('asks for missing details', () => {
    const r = recommendTarget({ ...base, heightCm: null, age: null });
    expect(r).toMatchObject({ kind: 'unavailable', missing: ['age', 'height'] });
  });

  it('never sets weight targets for minors', () => {
    expect(recommendTarget({ ...base, age: 16 })).toMatchObject({ kind: 'unavailable', headline: 'Weight targets are for adults' });
  });

  it('needs a goal', () => {
    expect(recommendTarget({ ...base, goal: null })).toMatchObject({ kind: 'unavailable', missing: ['goal'] });
  });
});

describe('recommendTarget: lose weight', () => {
  it('suggests a 5% first milestone with projected BMI and timeline', () => {
    const r = recommendTarget(base); // BMI 27.8
    expect(r).toMatchObject({ kind: 'target', targetKg: 85.5, changeKg: -4.5, bmiNow: 27.8, bmiTarget: 26.4 });
    if (r.kind === 'target') expect(r.timeline?.weeks).toEqual([5, 10]);
  });

  it('goes a little further at higher BMI when the waist confirms it', () => {
    expect(recommendTarget({ ...base, weightKg: 110, waistCm: 105 })).toMatchObject({ kind: 'target', targetKg: 102.5 }); // 7%
  });

  it('is gentler for trained lifters whose BMI may reflect muscle', () => {
    const r = recommendTarget({ ...base, experience: 'advanced', waistCm: 84 }); // WHtR 0.47
    expect(r).toMatchObject({ kind: 'target', targetKg: 87.5 }); // 3%
    expect(r.reasons.join(' ')).toMatch(/muscular/);
  });

  it('does not recommend loss near the lower healthy limit, and never below the BMI-20 floor', () => {
    expect(recommendTarget({ ...base, weightKg: 66 }).kind).toBe('maintain'); // BMI 20.4
    const r = recommendTarget({ ...base, weightKg: 67.5 }); // BMI 20.8 → floor at 64.8 kg
    expect(r.kind).toBe('maintain');
  });
});

describe('recommendTarget: other goals', () => {
  it('recomposition: maintain unless BMI is clearly high', () => {
    expect(recommendTarget({ ...base, goal: 'recomposition', weightKg: 80 }).kind).toBe('maintain');
    expect(recommendTarget({ ...base, goal: 'recomposition', weightKg: 95 })).toMatchObject({ kind: 'target', targetKg: 91 }); // 4%
  });

  it('build muscle: conservative gain by experience, capped, or maintenance at higher BMI', () => {
    expect(recommendTarget({ ...base, goal: 'muscle', weightKg: 70 })).toMatchObject({ kind: 'target', targetKg: 73 }); // 0.25 × 12
    expect(recommendTarget({ ...base, goal: 'muscle', weightKg: 70, experience: 'advanced' })).toMatchObject({ targetKg: 71 });
    expect(recommendTarget({ ...base, goal: 'muscle', weightKg: 88 }).kind).toBe('maintain'); // BMI 27.2
  });

  it('maintain fitness keeps weight; strength and endurance focus on performance', () => {
    expect(recommendTarget({ ...base, goal: 'general_fitness' })).toMatchObject({ kind: 'maintain', targetKg: 90 });
    expect(recommendTarget({ ...base, goal: 'strength' }).kind).toBe('performance');
    expect(recommendTarget({ ...base, goal: 'endurance' }).kind).toBe('performance');
  });
});

describe('suggestsUpdate', () => {
  it('offers a changed recommendation only when it differs by at least 1 kg', () => {
    const r = recommendTarget(base);
    expect(suggestsUpdate(85.5, r)).toBe(false);
    expect(suggestsUpdate(80, r)).toBe(true);
    expect(suggestsUpdate(null, r)).toBe(false);
    expect(suggestsUpdate(80, recommendTarget({ ...base, goal: 'strength' }))).toBe(false);
  });
});
