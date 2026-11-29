import { parseAlternatives, suggestSwaps, type SwapCandidate } from './swap';

const ex = (id: string, name: string, primary: string[], secondary: string[], equipment: string, kind: SwapCandidate['kind'] = 'weight_reps'): SwapCandidate =>
  ({ id, name, kind, equipment, primary_muscle: 'back', secondary_muscles: [], primary_regions: primary, secondary_regions: secondary }) as SwapCandidate;

const pulldown = ex('1', 'Lat Pulldown', ['lats'], ['biceps', 'upper_back'], 'cable');
const pullup = ex('2', 'Pull-Up', ['lats'], ['biceps', 'upper_back', 'forearms'], 'bodyweight', 'reps_only');
const row = ex('3', 'One-Arm Dumbbell Row', ['lats', 'upper_back'], ['rear_delts', 'biceps'], 'dumbbell');
const curl = ex('4', 'Barbell Curl', ['biceps'], ['forearms'], 'barbell');
const straightArm = ex('5', 'Straight-Arm Pulldown', ['lats'], [], 'cable');
const all = [pulldown, pullup, row, curl, straightArm];

describe('parseAlternatives', () => {
  it('reads Alt notes', () => {
    expect(parseAlternatives('Alt: Lat Pulldown')).toEqual(['Lat Pulldown']);
    expect(parseAlternatives('Superset with rows. Alt: Hack Squat or Leg Press')).toEqual(['Hack Squat', 'Leg Press']);
    expect(parseAlternatives(null)).toEqual([]);
  });
});

describe('suggestSwaps', () => {
  it('ranks same-muscle exercises and drops unrelated ones', () => {
    expect(suggestSwaps(pulldown, all).map((e) => e.name)).toEqual(['Straight-Arm Pulldown', 'Pull-Up', 'One-Arm Dumbbell Row']);
  });

  it('puts named program alternatives first', () => {
    expect(suggestSwaps(pullup, all, { alternatives: ['Lat Pulldown'] })[0].name).toBe('Lat Pulldown');
  });

  it('respects the equipment the user has', () => {
    expect(suggestSwaps(pulldown, all, { access: 'dumbbells' }).map((e) => e.name)).toEqual(['Pull-Up', 'One-Arm Dumbbell Row']);
  });
});
