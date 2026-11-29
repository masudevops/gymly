// Warm-up ramp for the first heavy exercise: roughly 50%, 70% and 85% of the working weight
// (matching the programs' warm-up guidance), plus an empty-bar set for barbell lifts.
import { BAR } from './plates';
import { displayToKg, kgToDisplay, roundToIncrement, type Unit } from './fitness';

export type WarmupSet = { weightKg: number; reps: number };

const RAMP = [
  { pct: 0.5, reps: 8 },
  { pct: 0.7, reps: 5 },
  { pct: 0.85, reps: 3 },
];

/** Warm-up sets for a working weight (kg). Skips steps that round to the bar, each other or the work weight. */
export function warmupSets(workKg: number, unit: Unit, barbell: boolean): WarmupSet[] {
  if (!(workKg > 0)) return [];
  const work = kgToDisplay(workKg, unit);
  const bar = barbell ? BAR[unit] : 0;
  const out: { w: number; reps: number }[] = barbell && work > bar * 1.5 ? [{ w: bar, reps: 10 }] : [];
  for (const step of RAMP) {
    const w = Math.max(roundToIncrement(work * step.pct, unit), bar);
    const prev = out[out.length - 1]?.w ?? 0;
    if (w > prev && w < work) out.push({ w, reps: step.reps });
  }
  return out.map((s) => ({ weightKg: displayToKg(s.w, unit), reps: s.reps }));
}
