// Body and nutrition estimates: BMI, BMR (Mifflin-St Jeor), TDEE, calorie and macro targets, timelines.
// Pure and deterministic; weights in kg, heights in cm. Every number here is an estimate for general
// guidance and the UI says so. Adult-only formulas return null for under-18s instead of guessing.

export type Sex = 'male' | 'female' | 'unspecified';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type FitnessGoal = 'fat_loss' | 'recomposition' | 'muscle' | 'strength' | 'general_fitness' | 'endurance' | 'hybrid';

export const ADULT_AGE = 18;
export const MIN_AGE = 13; // matches the Terms of Service
export const MAX_AGE = 100;

export const ACTIVITY_LEVELS: { value: ActivityLevel; factor: number; title: string; body: string }[] = [
  { value: 'sedentary', factor: 1.2, title: 'Mostly sitting', body: 'Desk job, little walking outside workouts.' },
  { value: 'light', factor: 1.375, title: 'Lightly active', body: 'Some walking most days, on your feet now and then.' },
  { value: 'moderate', factor: 1.55, title: 'Moderately active', body: 'On your feet a lot, or active most days.' },
  { value: 'active', factor: 1.725, title: 'Very active', body: 'Physical job or hard training most days.' },
  { value: 'very_active', factor: 1.9, title: 'Extremely active', body: 'Manual labour plus hard training.' },
];

const factorOf = (a: ActivityLevel) => ACTIVITY_LEVELS.find((l) => l.value === a)!.factor;
const round = (n: number, step: number) => Math.round(n / step) * step;

/** Age from a birth year (the app stores current year minus the age the user entered). */
export function ageFrom(birthYear: number | null | undefined, now = new Date()): number | null {
  if (!birthYear) return null;
  const age = now.getFullYear() - birthYear;
  return age >= 0 && age <= 120 ? age : null;
}

export const birthYearFor = (age: number, now = new Date()) => now.getFullYear() - age;

const validWeight = (kg: number | null | undefined): kg is number => typeof kg === 'number' && kg >= 20 && kg <= 400;
const validHeight = (cm: number | null | undefined): cm is number => typeof cm === 'number' && cm >= 100 && cm <= 250;

// ─── BMI ────────────────────────────────────────────────────────────────────

/** kg / m², one decimal. Null for missing or out-of-range inputs. */
export function bmi(weightKg: number | null | undefined, heightCm: number | null | undefined): number | null {
  if (!validWeight(weightKg) || !validHeight(heightCm)) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

export type BmiCategory = 'underweight' | 'healthy' | 'overweight' | 'obese';

export const BMI_BANDS: { category: BmiCategory; label: string; from: number; to: number }[] = [
  { category: 'underweight', label: 'Underweight', from: 0, to: 18.5 },
  { category: 'healthy', label: 'Healthy range', from: 18.5, to: 25 },
  { category: 'overweight', label: 'Overweight', from: 25, to: 30 },
  { category: 'obese', label: 'Obesity range', from: 30, to: Infinity },
];

/** Standard adult categories (WHO). Null for under-18s or unknown age: adult cut-offs don't apply to them. */
export function bmiCategory(value: number | null, age: number | null): BmiCategory | null {
  if (value === null || age === null || age < ADULT_AGE) return null;
  return BMI_BANDS.find((b) => value >= b.from && value < b.to)!.category;
}

/** Weight (kg) at a given BMI for this height. */
export const weightAtBmi = (target: number, heightCm: number) => target * (heightCm / 100) ** 2;

// ─── Energy ─────────────────────────────────────────────────────────────────

/** Mifflin-St Jeor basal metabolic rate in kcal/day. Adults only; 'unspecified' uses the midpoint constant. */
export function bmr(p: { weightKg: number | null | undefined; heightCm: number | null | undefined; age: number | null; sex: Sex | null | undefined }): number | null {
  if (!validWeight(p.weightKg) || !validHeight(p.heightCm) || p.age === null || p.age < ADULT_AGE || p.age > MAX_AGE || !p.sex) return null;
  const s = p.sex === 'male' ? 5 : p.sex === 'female' ? -161 : -78;
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + s;
}

/** Maintenance calories: BMR × activity factor. */
export function tdee(bmrKcal: number | null, activity: ActivityLevel | null | undefined): number | null {
  if (bmrKcal === null || !activity) return null;
  return bmrKcal * factorOf(activity);
}

export type CalorieTarget = { kcal: number; maintenance: number; change: number; note: string; adjustment: number };

/**
 * Daily calorie target for a goal. Deficits and surpluses are capped and the target never drops below
 * BMR, so recommendations stay moderate. `adjustment` is a user-accepted check-in tweak; the result stays
 * within 75–120% of maintenance and above BMR whatever it is. Rounded to 10 kcal.
 */
export function calorieTarget(maintenance: number | null, bmrKcal: number | null, goal: FitnessGoal | null | undefined, adjustment = 0): CalorieTarget | null {
  if (maintenance === null || bmrKcal === null) return null;
  let kcal = maintenance;
  let note = 'Around maintenance: enough to fuel training and recovery.';
  if (goal === 'fat_loss') {
    kcal = Math.max(maintenance - Math.min(maintenance * 0.2, 500), bmrKcal);
    note = 'A moderate deficit for steady fat loss without crash dieting.';
  } else if (goal === 'recomposition') {
    kcal = Math.max(maintenance - Math.min(maintenance * 0.1, 300), bmrKcal);
    note = 'A small deficit: lose fat slowly while high protein and training protect muscle.';
  } else if (goal === 'muscle') {
    kcal = maintenance + Math.min(maintenance * 0.1, 300);
    note = 'A small surplus to support muscle growth while limiting fat gain.';
  }
  const base = kcal;
  kcal = Math.min(Math.max(base + adjustment, bmrKcal, maintenance * 0.75), maintenance * 1.2);
  const m = round(maintenance, 10);
  const t = round(kcal, 10);
  return { kcal: t, maintenance: m, change: t - m, note, adjustment: t - round(base, 10) };
}

export type Macros = { proteinG: number; fatG: number; carbsG: number };

/**
 * Protein 1.6 g/kg (2.0 g/kg in a deficit), fat ~27.5% of calories (at least 0.6 g/kg), carbs the rest.
 * Protein uses a reference weight capped at BMI 27 so very heavy bodies don't get extreme targets.
 */
export function macroTargets(kcal: number, weightKg: number, heightCm: number, goal: FitnessGoal | null | undefined): Macros {
  const refKg = Math.min(weightKg, weightAtBmi(27, heightCm));
  const perKg = goal === 'fat_loss' || goal === 'recomposition' ? 2.0 : 1.6;
  const proteinG = refKg * perKg;
  let fatG = Math.max((kcal * 0.275) / 9, 0.6 * refKg);
  let carbsG = (kcal - proteinG * 4 - fatG * 9) / 4;
  if (carbsG < 0) {
    fatG = Math.max(0, (kcal - proteinG * 4) / 9);
    carbsG = 0;
  }
  return { proteinG: round(proteinG, 5), fatG: round(fatG, 5), carbsG: round(carbsG, 5) };
}

// ─── Activity & training ────────────────────────────────────────────────────

/** Daily step range and the WHO weekly activity guideline. */
export function activityTargets(goal: FitnessGoal | null | undefined): { steps: [number, number]; weeklyMinutes: [number, number] } {
  return { steps: goal === 'fat_loss' || goal === 'recomposition' ? [8000, 10000] : [7000, 9000], weeklyMinutes: [150, 300] };
}

/** Recommended resistance-training days per week by experience. */
export function recommendedTrainingDays(experience: 'beginner' | 'intermediate' | 'advanced' | null | undefined): [number, number] {
  if (experience === 'advanced') return [4, 6];
  if (experience === 'intermediate') return [3, 5];
  return [2, 4];
}

// ─── Goals ──────────────────────────────────────────────────────────────────

/** Goals where the scale is the main measure; others focus on performance and measurements. */
export const WEIGHT_GOALS: FitnessGoal[] = ['fat_loss', 'muscle'];

/** An optional first milestone: about 5% down for fat loss, 2.5% up for muscle. Null for other goals. */
export function suggestedMilestone(currentKg: number | null, goal: FitnessGoal | null | undefined): number | null {
  if (!validWeight(currentKg)) return null;
  if (goal === 'fat_loss') return Math.round(currentKg * 0.95 * 2) / 2;
  if (goal === 'muscle') return Math.round(currentKg * 1.025 * 2) / 2;
  return null;
}

export type Timeline = { direction: 'lose' | 'gain' | 'at_target'; weeks: [number, number] | null };

/**
 * Rough weeks to a target at sustainable rates: losing 0.5–1% of body weight a week, gaining
 * 0.15–0.25 kg a week. A projection only; real progress is rarely linear.
 */
export function goalTimeline(currentKg: number | null, targetKg: number | null): Timeline | null {
  if (!validWeight(currentKg) || !validWeight(targetKg)) return null;
  const diff = targetKg - currentKg;
  if (Math.abs(diff) < 0.5) return { direction: 'at_target', weeks: null };
  if (diff < 0) {
    const loss = -diff;
    return { direction: 'lose', weeks: [Math.ceil(loss / (currentKg * 0.01)), Math.ceil(loss / (currentKg * 0.005))] };
  }
  return { direction: 'gain', weeks: [Math.ceil(diff / 0.25), Math.ceil(diff / 0.15)] };
}

// ─── Validation (form input in display units already converted to kg / cm) ──

export type BodyInput = { age: number | null; heightCm: number | null; weightKg: number | null; targetKg?: number | null };

export function validateBody(i: BodyInput): Partial<Record<keyof BodyInput, string>> {
  const e: Partial<Record<keyof BodyInput, string>> = {};
  if (i.age !== null && (!Number.isInteger(i.age) || i.age < MIN_AGE || i.age > MAX_AGE)) e.age = `Enter an age from ${MIN_AGE} to ${MAX_AGE}.`;
  if (i.heightCm !== null && !validHeight(i.heightCm)) e.heightCm = 'Enter a height between 100 and 250 cm (3 ft 4 in to 8 ft 2 in).';
  if (i.weightKg !== null && !validWeight(i.weightKg)) e.weightKg = 'Enter a weight between 20 and 400 kg (44 to 880 lb).';
  if (i.targetKg != null && !validWeight(i.targetKg)) e.targetKg = 'Enter a target between 20 and 400 kg (44 to 880 lb).';
  return e;
}

// ─── Units ──────────────────────────────────────────────────────────────────

const CM_PER_IN = 2.54;
export const cmToFtIn = (cm: number) => {
  const total = Math.round(cm / CM_PER_IN);
  return { ft: Math.floor(total / 12), inch: total % 12 };
};
export const ftInToCm = (ft: number, inch: number) => Math.round((ft * 12 + inch) * CM_PER_IN * 10) / 10;
