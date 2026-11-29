// Pure helpers for the Programs tab's "days per week" picker. Unit-tested in recommend.test.ts.

export type Level = 'beginner' | 'intermediate' | 'advanced';

/**
 * Program goals that half-match a user goal. Body-composition goals have no programs of their own:
 * fat loss and recomposition are served by strength-and-size or general plans plus the calorie target.
 */
const PARTIAL_FIT: Record<string, string[]> = {
  strength: ['hybrid'],
  muscle: ['hybrid'],
  recomposition: ['hybrid', 'muscle'],
  fat_loss: ['general_fitness', 'hybrid'],
};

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

export type EquipmentAccess = 'full_gym' | 'dumbbells' | 'bodyweight';
export type Prefs = { goal?: string | null; equipment?: EquipmentAccess | null; sessionMinutes?: number | null };
/** Program facts the scoring reads, computed from program data by the caller. */
export type Scored = { id: string; level: Level; goal?: string | null; featured?: boolean; equipment?: string[]; maxMinutes?: number };

/** Equipment each access level covers. A full gym covers everything. */
const ACCESS: Record<EquipmentAccess, string[] | null> = {
  full_gym: null,
  dumbbells: ['dumbbell', 'bodyweight', 'band', 'kettlebell'],
  bodyweight: ['bodyweight', 'band'],
};

export const equipmentFits = (programEquipment: string[] | undefined, access: EquipmentAccess | null | undefined) =>
  !access || !programEquipment || ACCESS[access] === null || programEquipment.every((e) => ACCESS[access]!.includes(e));

/** Sessions fit when the longest one is within 10 minutes of the preferred length. */
export const durationFits = (maxMinutes: number | undefined, preferred: number | null | undefined) =>
  !preferred || maxMinutes === undefined || maxMinutes <= preferred + 10;

const goalFit = (programGoal: string | null | undefined, goal: string | null | undefined) => {
  if (!goal || !programGoal) return 1;
  if (programGoal === goal) return 0;
  return PARTIAL_FIT[goal]?.includes(programGoal) ? 0.5 : 1;
};

/**
 * The program to badge "Recommended": equipment the user has comes first (a home trainee never gets a
 * barbell plan), then an exact level match or the nearest level (ties go to the easier program), then the
 * user's goal (exact, then related via PARTIAL_FIT), then session length. Featured plans are already
 * promoted in their own row, so on a full tie a regular plan gets the badge. Then list order.
 * Null when there are no programs.
 */
export function recommendedProgramId<T extends Scored>(programs: T[], experience: Level | null | undefined, prefs: Prefs | string | null = {}): string | null {
  if (programs.length === 0) return null;
  const pr: Prefs = typeof prefs === 'string' || prefs === null ? { goal: prefs } : prefs;
  const target = LEVEL_RANK[experience ?? 'beginner'];
  // Lower is better, compared left to right.
  const score = (p: T) => [
    equipmentFits(p.equipment, pr.equipment) ? 0 : 1,
    Math.abs(LEVEL_RANK[p.level] - target),
    LEVEL_RANK[p.level],
    goalFit(p.goal, pr.goal),
    durationFits(p.maxMinutes, pr.sessionMinutes) ? 0 : 1,
    p.featured ? 1 : 0,
  ];
  let best = programs[0];
  for (const p of programs) {
    const a = score(p);
    const b = score(best);
    const i = a.findIndex((v, k) => v !== b[k]);
    if (i >= 0 && a[i] < b[i]) best = p;
  }
  return best.id;
}

const GOAL_WORDS: Record<string, string> = {
  strength: 'strength', muscle: 'muscle', general_fitness: 'general fitness', endurance: 'endurance',
  hybrid: 'strength and size', fat_loss: 'fat loss', recomposition: 'recomposition',
};
const ACCESS_WORDS: Record<EquipmentAccess, string> = { full_gym: 'a full gym', dumbbells: 'dumbbells at home', bodyweight: 'no equipment' };

/** Plain-language reasons the recommended plan was picked, listing only the factors it actually matches. */
export function recommendationReasons(p: Scored, experience: Level | null | undefined, days: number, prefs: Prefs): string[] {
  const out = [`${days} days a week`];
  if (experience && p.level === experience) out.push(`${experience} level`);
  if (prefs.goal && goalFit(p.goal, prefs.goal) < 1) out.push(`your ${GOAL_WORDS[prefs.goal] ?? prefs.goal} goal`);
  if (prefs.equipment && equipmentFits(p.equipment, prefs.equipment)) out.push(ACCESS_WORDS[prefs.equipment]);
  if (prefs.sessionMinutes && durationFits(p.maxMinutes, prefs.sessionMinutes)) out.push(`sessions under ${prefs.sessionMinutes + 10} min`);
  return out;
}
