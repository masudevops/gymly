import { displayToKg } from './fitness';
import { formatPlates, platesPerSide } from './plates';
import { warmupSets } from './warmup';

describe('platesPerSide', () => {
  it('loads standard plates per side', () => {
    expect(platesPerSide(100, 'kg')).toMatchObject({ perSide: [25, 15], remainder: 0 });
    expect(platesPerSide(62.5, 'kg').perSide).toEqual([20, 1.25]);
    expect(platesPerSide(225, 'lb').perSide).toEqual([45, 45]);
  });

  it('reports what standard plates cannot make, and weights at or below the bar', () => {
    expect(platesPerSide(101, 'kg').remainder).toBe(1);
    expect(platesPerSide(20, 'kg')).toMatchObject({ perSide: [], belowBar: false });
    expect(platesPerSide(15, 'kg').belowBar).toBe(true);
  });

  it('groups repeated plates', () => {
    expect(formatPlates([20, 20, 10, 2.5])).toBe('2×20 + 10 + 2.5');
  });
});

describe('warmupSets', () => {
  it('ramps a barbell lift from the empty bar', () => {
    expect(warmupSets(100, 'kg', true)).toEqual([
      { weightKg: 20, reps: 10 },
      { weightKg: 50, reps: 8 },
      { weightKg: 70, reps: 5 },
      { weightKg: 85, reps: 3 },
    ]);
  });

  it('skips steps that collapse onto the bar or each other for light weights', () => {
    expect(warmupSets(30, 'kg', true).map((s) => s.weightKg)).toEqual([20, 25]);
    expect(warmupSets(10, 'kg', false).map((s) => s.weightKg)).toEqual([5, 7.5]);
  });

  it('rounds to 5 lb in pounds', () => {
    expect(warmupSets(displayToKg(225, 'lb'), 'lb', true).map((s) => Math.round(s.weightKg / 0.45359237))).toEqual([45, 115, 160, 190]);
  });
});
