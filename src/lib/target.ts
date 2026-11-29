// Recommended first milestone for a goal: deterministic, conservative rules that use BMI only as one
// signal. Waist-to-height ratio (when a waist is logged) and training experience temper BMI, which
// overstates body fat in muscular people. Adults only. Always optional: the user accepts, edits or skips.
import { ADULT_AGE, bmi, goalTimeline, weightAtBmi, type FitnessGoal, type Timeline } from './body';

export type TargetInput = {
  goal: FitnessGoal | null;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  experience: 'beginner' | 'intermediate' | 'advanced' | null;
  waistCm?: number | null;
};

export type TargetRecommendation =
  | {
      kind: 'target'; // a weight milestone to move toward
      targetKg: number;
      changeKg: number;
      bmiNow: number;
      bmiTarget: number;
      timeline: Timeline | null;
      headline: string;
      reasons: string[];
    }
  | { kind: 'maintain'; targetKg: number; bmiNow: number; headline: string; reasons: string[] }
  | { kind: 'performance'; bmiNow: number | null; headline: string; reasons: string[] }
  | { kind: 'unavailable'; headline: string; reasons: string[]; missing: string[] };

/** Never suggest going below this BMI, whatever the goal: a safety floor, not an "ideal" weight. */
export const FLOOR_BMI = 20;
/** Gain suggestions stop here; above it, muscle is better built at maintenance. */
const GAIN_CEILING_BMI = 27;
const MIN_CHANGE_KG = 1;

const half = (kg: number) => Math.round(kg * 2) / 2;

/** Waist-to-height ratio; 0.5 and above suggests excess abdominal fat regardless of BMI. */
export const waistToHeight = (waistCm: number | null | undefined, heightCm: number) => (waistCm ? waistCm / heightCm : null);

export function recommendTarget(i: TargetInput): TargetRecommendation {
  const missing = [i.age === null && 'age', i.heightCm === null && 'height', i.weightKg === null && 'current weight'].filter(Boolean) as string[];
  if (missing.length) {
    return { kind: 'unavailable', headline: 'Add a few details for a recommendation', reasons: [`We need your ${missing.join(', ')} to suggest a realistic milestone.`], missing };
  }
  if (i.age! < ADULT_AGE) {
    return {
      kind: 'unavailable',
      headline: 'Weight targets are for adults',
      reasons: ['Bodies are still growing under 18, so Gymly doesn’t set weight targets. Focus on getting stronger, training consistently, eating well and sleeping enough.'],
      missing: [],
    };
  }
  const weight = i.weightKg!;
  const height = i.heightCm!;
  const bmiNow = bmi(weight, height)!;
  const whtr = waistToHeight(i.waistCm, height);
  const trained = i.experience === 'intermediate' || i.experience === 'advanced';
  // BMI 25–30 in a trained lifter with a lean waist (or no waist logged) is often muscle, not fat.
  const muscularCaveat = bmiNow >= 25 && bmiNow < 30 && trained && (whtr === null || whtr < 0.5);
  const caveat = 'BMI can read high for muscular people, so treat this as a starting point. Your waist, strength and how you feel matter too.';

  const target = (targetKg: number, headline: string, reasons: string[]): TargetRecommendation => {
    const t = half(targetKg);
    return { kind: 'target', targetKg: t, changeKg: t - weight, bmiNow, bmiTarget: bmi(t, height)!, timeline: goalTimeline(weight, t), headline, reasons };
  };
  const maintain = (headline: string, reasons: string[]): TargetRecommendation => ({ kind: 'maintain', targetKg: half(weight), bmiNow, headline, reasons });
  const floorKg = weightAtBmi(FLOOR_BMI, height);

  switch (i.goal) {
    case 'fat_loss': {
      if (bmiNow < 21) {
        return maintain('Hold your weight and build strength', [
          `Your BMI (${bmiNow}) is already at the lower end of the healthy range, so losing more isn’t recommended.`,
          'Training at maintenance will improve body composition without the risks of eating too little.',
        ]);
      }
      // 5% is a well-evidenced, health-meaningful first step; less when BMI may be inflated by muscle,
      // a bit more at higher BMI where the waist confirms excess fat.
      const pct = muscularCaveat ? 0.03 : bmiNow >= 30 && (whtr === null || whtr >= 0.5) ? 0.07 : 0.05;
      const t = Math.max(weight * (1 - pct), floorKg);
      if (weight - t < MIN_CHANGE_KG) return maintain('Maintain and recompose', ['You’re close to the lower healthy limit for your height, so maintaining and building muscle is the better next step.']);
      return target(t, `Lose about ${Math.round(pct * 100)}% as a first milestone`, [
        `A ${Math.round(pct * 100)}% loss is realistic and already improves health markers. Once you reach it, Gymly suggests the next step.`,
        ...(whtr !== null && whtr >= 0.5 ? ['Your waist-to-height ratio supports losing some fat.'] : []),
        ...(muscularCaveat ? [caveat] : []),
      ]);
    }
    case 'recomposition': {
      if (bmiNow >= 27 && !muscularCaveat) {
        return target(Math.max(weight * 0.96, floorKg), 'Lose a little while building muscle', [
          'A slow 3–5% loss with high protein and hard training lets you lose fat while keeping, or even building, muscle.',
          'Expect your waist to shrink faster than the scale moves.',
        ]);
      }
      return maintain('Keep your weight steady and change your shape', [
        'Recomposition works best near maintenance: eat a small deficit, keep protein high and train hard.',
        'Track your waist and strength; the scale may barely move while you lose fat and gain muscle.',
        ...(muscularCaveat ? [caveat] : []),
      ]);
    }
    case 'muscle':
    case 'hybrid': {
      if (bmiNow >= GAIN_CEILING_BMI) {
        return maintain('Build muscle at maintenance', [
          'At your current BMI, gaining more weight would mostly add fat. Building muscle at maintenance (with high protein) is the better approach.',
          ...(muscularCaveat ? [caveat] : []),
        ]);
      }
      // About 12 weeks of lean gain: newer lifters can add muscle faster.
      const perWeek = i.experience === 'advanced' ? 0.1 : i.experience === 'intermediate' ? 0.15 : 0.25;
      const t = Math.min(weight + perWeek * 12, weightAtBmi(GAIN_CEILING_BMI, height));
      if (t - weight < MIN_CHANGE_KG) return maintain('Build muscle at maintenance', ['You’re near the upper end for lean gaining, so focus on progressive training at maintenance.']);
      return target(t, 'Gain slowly to build lean muscle', [
        `About ${perWeek} kg a week for 12 weeks suits ${i.experience ?? 'beginner'} lifters: enough to build muscle while keeping fat gain low.`,
        ...(bmiNow < 18.5 ? ['Your BMI is below the healthy range, so gaining some weight also supports your health.'] : []),
      ]);
    }
    case 'general_fitness':
      return maintain('Maintain your weight', [
        'For general fitness, keeping your weight stable while training consistently is the goal.',
        ...(bmiNow >= 30 ? ['If you’d like to lose some weight too, switch your goal to Lose weight for a gradual milestone.'] : []),
      ]);
    case 'strength':
      return { kind: 'performance', bmiNow, headline: 'Focus on performance, not the scale', reasons: ['Strength is best measured by your lifts. Eat around maintenance with plenty of protein and track your personal records.'] };
    case 'endurance':
      return { kind: 'performance', bmiNow, headline: 'Focus on fitness, not the scale', reasons: ['Endurance is best measured by how far, how fast and how easily you go. Fuel your training and track your consistency.'] };
    default:
      return { kind: 'unavailable', headline: 'Choose a goal first', reasons: ['Pick a main goal to get a recommendation that fits it.'], missing: ['goal'] };
  }
}

/** Whether an accepted target differs enough from a fresh recommendation to offer the update (never applied silently). */
export function suggestsUpdate(acceptedKg: number | null, rec: TargetRecommendation): boolean {
  if (acceptedKg === null || (rec.kind !== 'target' && rec.kind !== 'maintain')) return false;
  return Math.abs(rec.targetKg - acceptedKg) >= MIN_CHANGE_KG;
}
