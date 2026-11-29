import { exerciseRegions, heatTier, regionList, regionsForSets, regionVolume, type RegionSource } from './muscles';

const bench: RegionSource = { primary_muscle: 'chest', secondary_muscles: ['triceps', 'shoulders'], primary_regions: ['chest'], secondary_regions: ['front_delts', 'triceps'] };
const pushdown: RegionSource = { primary_muscle: 'triceps', secondary_muscles: [], primary_regions: ['triceps'], secondary_regions: [] };
const incline: RegionSource = { primary_muscle: 'chest', secondary_muscles: ['shoulders'], primary_regions: ['upper_chest'], secondary_regions: ['front_delts', 'triceps'] };

describe('exerciseRegions', () => {
  it('uses stored regions when present', () => {
    expect(exerciseRegions(bench)).toEqual({ primary: ['chest'], secondary: ['front_delts', 'triceps'] });
  });

  it('falls back to coarse groups for custom exercises', () => {
    expect(exerciseRegions({ primary_muscle: 'back', secondary_muscles: ['biceps', 'shoulders'] })).toEqual({
      primary: ['lats', 'upper_back'],
      secondary: ['biceps', 'front_delts', 'side_delts'],
    });
  });

  it('gives cardio no regions and full body every region', () => {
    expect(exerciseRegions({ primary_muscle: 'cardio', secondary_muscles: [] }).primary).toEqual([]);
    expect(exerciseRegions({ primary_muscle: 'full_body', secondary_muscles: [] }).primary).toHaveLength(20);
  });

  it('never lists a region as both primary and secondary', () => {
    const r = exerciseRegions({ ...bench, secondary_regions: ['chest', 'triceps'] });
    expect(r.secondary).toEqual(['triceps']);
  });
});

describe('regionsForSets', () => {
  it('marks direct targets primary and helpers secondary for a session', () => {
    expect(regionsForSets([{ exercise: bench, sets: 3 }, { exercise: pushdown, sets: 3 }])).toEqual({
      primary: ['chest', 'triceps'],
      secondary: ['front_delts'],
    });
  });

  it('demotes lightly trained regions below the weekly threshold to secondary', () => {
    const r = regionsForSets([{ exercise: bench, sets: 3 }, { exercise: incline, sets: 2 }], 3);
    expect(r.primary).toEqual(['chest']);
    expect(r.secondary).toEqual(['upper_chest', 'front_delts', 'triceps']);
  });
});

describe('regionList', () => {
  it('reads naturally', () => {
    expect(regionList(['chest'])).toBe('Chest');
    expect(regionList(['chest', 'front_delts', 'triceps'])).toBe('Chest, Front delts and Triceps');
    expect(regionList([])).toBe('');
  });
});

describe('regionVolume and heatTier', () => {
  it('counts primary sets fully and secondary sets at half', () => {
    const v = regionVolume([{ ...bench, sets: 4 }, { ...pushdown, sets: 3 }]);
    expect(v.get('chest')).toBe(4);
    expect(v.get('triceps')).toBe(5); // 3 direct + 4 × 0.5
    expect(v.get('front_delts')).toBe(2);
  });

  it('bands weekly sets into shades', () => {
    expect([0, 1, 3, 6, 9.5, 10, 20].map(heatTier)).toEqual([0, 1, 2, 3, 3, 4, 4]);
  });
});
