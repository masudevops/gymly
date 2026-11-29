// Detailed muscle regions for the anatomy map. Built-in exercises store their regions in the database
// (exercises.primary_regions / secondary_regions); custom exercises fall back to their coarse groups.
import type { Enums } from '@/lib/database.types';

export type MuscleRegion = Enums<'muscle_region'>;
type MuscleGroup = Enums<'muscle_group'>;

export const REGION_LABELS: Record<MuscleRegion, string> = {
  chest: 'Chest',
  upper_chest: 'Upper chest',
  front_delts: 'Front delts',
  side_delts: 'Side delts',
  rear_delts: 'Rear delts',
  triceps: 'Triceps',
  biceps: 'Biceps',
  forearms: 'Forearms',
  traps: 'Traps',
  lats: 'Lats',
  upper_back: 'Upper back',
  lower_back: 'Lower back',
  abs: 'Abs',
  obliques: 'Obliques',
  glutes: 'Glutes',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  calves: 'Calves',
  adductors: 'Adductors',
  abductors: 'Hip abductors',
};

export const ALL_REGIONS = Object.keys(REGION_LABELS) as MuscleRegion[];

/** Regions a coarse muscle group stands for, used for custom exercises without region data. */
const GROUP_REGIONS: Record<MuscleGroup, MuscleRegion[]> = {
  chest: ['chest', 'upper_chest'],
  back: ['lats', 'upper_back'],
  shoulders: ['front_delts', 'side_delts'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  forearms: ['forearms'],
  quads: ['quads'],
  hamstrings: ['hamstrings'],
  glutes: ['glutes'],
  calves: ['calves'],
  core: ['abs', 'obliques'],
  full_body: ALL_REGIONS,
  cardio: [],
};

export type RegionSource = {
  primary_muscle: MuscleGroup;
  secondary_muscles: MuscleGroup[];
  primary_regions?: MuscleRegion[] | null;
  secondary_regions?: MuscleRegion[] | null;
};

export type RegionSplit = { primary: MuscleRegion[]; secondary: MuscleRegion[] };

/** An exercise's regions: stored detail when present, otherwise derived from its coarse groups. */
export function exerciseRegions(e: RegionSource): RegionSplit {
  if (e.primary_regions?.length) {
    const primary = [...new Set(e.primary_regions)];
    return { primary, secondary: [...new Set(e.secondary_regions ?? [])].filter((r) => !primary.includes(r)) };
  }
  const primary = GROUP_REGIONS[e.primary_muscle];
  const secondary = [...new Set(e.secondary_muscles.flatMap((m) => (m === 'full_body' ? [] : GROUP_REGIONS[m])))].filter((r) => !primary.includes(r));
  return { primary: [...primary], secondary };
}

/**
 * Highlights for a session or a program: a region is primary once it gets at least `primaryMin` sets
 * as a primary target; anything else it gets (fewer direct sets, or only helping) is secondary.
 * Output follows ALL_REGIONS order so labels read top to bottom.
 */
export function regionsForSets(items: { exercise: RegionSource; sets: number }[], primaryMin = 1): RegionSplit {
  const direct = new Map<MuscleRegion, number>();
  const touched = new Set<MuscleRegion>();
  for (const { exercise, sets } of items) {
    const r = exerciseRegions(exercise);
    for (const m of r.primary) {
      direct.set(m, (direct.get(m) ?? 0) + sets);
      touched.add(m);
    }
    for (const m of r.secondary) touched.add(m);
  }
  const primary = ALL_REGIONS.filter((m) => (direct.get(m) ?? 0) >= primaryMin);
  return { primary, secondary: ALL_REGIONS.filter((m) => touched.has(m) && !primary.includes(m)) };
}

/** "Chest, Front delts and Triceps". */
export function regionList(regions: MuscleRegion[]): string {
  const names = regions.map((r) => REGION_LABELS[r]);
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
