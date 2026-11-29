// Pure helpers for the Programs tab's "days per week" picker. Unit-tested in recommend.test.ts.

export type Level = 'beginner' | 'intermediate' | 'advanced';

const LEVEL_RANK: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/** Distinct days-per-week values that have programs, ascending. */
export function availableDayCounts(programs: { days_per_week: number }[]): number[] {
  return [...new Set(programs.map((p) => p.days_per_week))].sort((a, b) => a - b);
}

/**
 * The day count to preselect: the user's onboarding choice if programs exist for it,
 * otherwise the closest available count (ties go to fewer days, the easier commitment).
 */
export function defaultDayCount(trainingDays: number | null | undefined, available: number[]): number | null {
  if (available.length === 0) return null;
  if (!trainingDays) return available[0];
  return available.reduce((best, d) => {
    const diff = Math.abs(d - trainingDays);
    const bestDiff = Math.abs(best - trainingDays);
    return diff < bestDiff || (diff === bestDiff && d < best) ? d : best;
  });
}

/**
 * The program to badge "Recommended" for this experience level: an exact level match first,
 * otherwise the nearest level (ties go to the easier program). Among equally close plans, one built for
 * the user's goal wins; a strength-and-size (hybrid) plan half-matches both strength and muscle goals.
 * Featured plans are already promoted in their own row, so on a full tie a regular plan gets the badge.
 * Then list order. Null when there are no programs.
 */
export function recommendedProgramId<T extends { id: string; level: Level; goal?: string | null; featured?: boolean }>(
  programs: T[],
  experience: Level | null | undefined,
  goal?: string | null,
): string | null {
  if (programs.length === 0) return null;
  const target = LEVEL_RANK[experience ?? 'beginner'];
  // Lower is better, compared left to right.
  const goalFit = (p: T) => (!goal ? 1 : p.goal === goal ? 0 : p.goal === 'hybrid' && (goal === 'strength' || goal === 'muscle') ? 0.5 : 1);
  const score = (p: T) => [Math.abs(LEVEL_RANK[p.level] - target), LEVEL_RANK[p.level], goalFit(p), p.featured ? 1 : 0];
  let best = programs[0];
  for (const p of programs) {
    const a = score(p);
    const b = score(best);
    const i = a.findIndex((v, k) => v !== b[k]);
    if (i >= 0 && a[i] < b[i]) best = p;
  }
  return best.id;
}
