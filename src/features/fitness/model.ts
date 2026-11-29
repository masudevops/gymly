// Fitness profile model: goal options and one summary of every derived number for the dashboard.
// Built only from the profile and the latest weigh-in; nothing derived is stored.
import {
  activityTargets,
  ageFrom,
  ADULT_AGE,
  bmi,
  bmiCategory,
  bmr,
  calorieTarget,
  goalTimeline,
  macroTargets,
  recommendedTrainingDays,
  suggestedMilestone,
  tdee,
  WEIGHT_GOALS,
  type ActivityLevel,
  type FitnessGoal,
  type Sex,
} from '@/lib/body';
import { recommendTarget } from '@/lib/target';

export const GOAL_OPTIONS: { value: FitnessGoal; title: string; body: string }[] = [
  { value: 'recomposition', title: 'Body recomposition', body: 'Lose fat while building or keeping muscle.' },
  { value: 'muscle', title: 'Build muscle', body: 'Increase muscle size and strength.' },
  { value: 'fat_loss', title: 'Lose weight', body: 'Gradually reduce body weight.' },
  { value: 'general_fitness', title: 'Maintain fitness', body: 'Train consistently and feel good.' },
  { value: 'strength', title: 'Build strength', body: 'Lift heavier on the big compound movements.' },
  { value: 'endurance', title: 'Build endurance', body: 'Go longer, recover faster.' },
];

export const goalTitle = (g: FitnessGoal | null | undefined) => GOAL_OPTIONS.find((o) => o.value === g)?.title ?? 'Not set';

export type ProfileFitness = {
  goal: FitnessGoal | null;
  experience: 'beginner' | 'intermediate' | 'advanced' | null;
  training_days: number | null;
  birth_year: number | null;
  sex: Sex | null;
  height_cm: number | string | null;
  activity_level: ActivityLevel | null;
  target_weight_kg: number | string | null;
  goal_start_weight_kg: number | string | null;
  calorie_adjustment?: number | null;
};

const num = (v: number | string | null | undefined) => (v === null || v === undefined || v === '' ? null : Number(v));

export function fitnessSummary(p: ProfileFitness, latestKg: number | null, now = new Date(), waistCm: number | null = null) {
  const age = ageFrom(p.birth_year, now);
  const heightCm = num(p.height_cm);
  const targetKg = num(p.target_weight_kg);
  const startKg = num(p.goal_start_weight_kg) ?? latestKg;
  const minor = age !== null && age < ADULT_AGE;
  const bmiValue = bmi(latestKg, heightCm);
  const bmrKcal = bmr({ weightKg: latestKg, heightCm, age, sex: p.sex });
  const maintenance = tdee(bmrKcal, p.activity_level);
  const calories = calorieTarget(maintenance, bmrKcal, p.goal, p.calorie_adjustment ?? 0);
  const macros = calories && latestKg !== null && heightCm !== null ? macroTargets(calories.kcal, latestKg, heightCm, p.goal) : null;

  // What's still needed for calorie estimates, in the order the form asks for it.
  const missing: string[] = [];
  if (age === null) missing.push('age');
  if (!p.sex) missing.push('sex');
  if (heightCm === null) missing.push('height');
  if (latestKg === null) missing.push('weight');
  if (!p.activity_level) missing.push('activity level');

  return {
    age,
    minor,
    heightCm,
    currentKg: latestKg,
    startKg,
    targetKg,
    changeKg: latestKg !== null && startKg !== null ? latestKg - startKg : null,
    bmi: bmiValue,
    bmiCategory: bmiCategory(bmiValue, age),
    bmr: bmrKcal,
    calories: minor ? null : calories,
    macros: minor ? null : macros,
    activity: activityTargets(p.goal),
    trainingDays: recommendedTrainingDays(p.experience),
    plannedDays: p.training_days,
    milestone: suggestedMilestone(latestKg, p.goal),
    timeline: goalTimeline(latestKg, targetKg),
    weightFocused: !!p.goal && WEIGHT_GOALS.includes(p.goal),
    recommendation: recommendTarget({ goal: p.goal, age, heightCm, weightKg: latestKg, experience: p.experience, waistCm }),
    missing,
  };
}

export type FitnessSummary = ReturnType<typeof fitnessSummary>;

/** 0..1 progress from start to target weight (either direction); null without a target. */
export function goalProgress(startKg: number | null, currentKg: number | null, targetKg: number | null): number | null {
  if (startKg === null || currentKg === null || targetKg === null) return null;
  const total = targetKg - startKg;
  if (Math.abs(total) < 0.1) return 1;
  return Math.min(1, Math.max(0, (currentKg - startKg) / total));
}
