// Check-ins: compare the recorded weight trend with the goal and suggest a small calorie tweak.
// Suggestions only; the user decides whether to apply them. Needs ~3 weeks of weigh-ins.
import type { DayValue } from './body-trends';
import type { FitnessGoal } from './body';
import { fromDay } from './dates';

export const MIN_SPAN_DAYS = 21;
export const MIN_ENTRIES = 6;
const WINDOW_DAYS = 28;
const STEP = 150;

export type Rate = { kgPerWeek: number; pctPerWeek: number; days: number; entries: number };

/** Least-squares slope of weight over the last 4 weeks. Null until there's enough data to trust it. */
export function weeklyRate(weights: DayValue[], now = new Date()): Rate | null {
  const cutoff = now.getTime() - WINDOW_DAYS * 86400000;
  const pts = weights.map((w) => ({ t: fromDay(w.day).getTime(), y: w.value })).filter((p) => p.t >= cutoff);
  if (pts.length < MIN_ENTRIES) return null;
  const days = (pts[pts.length - 1].t - pts[0].t) / 86400000;
  if (days < MIN_SPAN_DAYS) return null;
  const n = pts.length;
  const mt = pts.reduce((a, p) => a + p.t, 0) / n;
  const my = pts.reduce((a, p) => a + p.y, 0) / n;
  const slope = pts.reduce((a, p) => a + (p.t - mt) * (p.y - my), 0) / pts.reduce((a, p) => a + (p.t - mt) ** 2, 0); // kg per ms
  const kgPerWeek = slope * 7 * 86400000;
  return { kgPerWeek, pctPerWeek: (kgPerWeek / my) * 100, days: Math.round(days), entries: n };
}

export type CheckIn = { status: 'on_track' | 'adjust' | 'wait'; delta: number; message: string };

/** Days to let an accepted change play out before suggesting another. */
export const SETTLE_DAYS = 14;

/**
 * Target weekly rates by goal (percent of body weight): fat loss −1% to −0.25%, muscle gain about
 * +0.1% to +0.5%, recomposition −0.75% to +0.25%, other goals within ±0.25%. Outside the band, suggest
 * ±150 kcal in the right direction, without pushing the total adjustment past ±500.
 */
export function checkIn(goal: FitnessGoal | null | undefined, rate: Rate, currentAdjustment: number, daysSinceAdjusted: number | null = null): CheckIn {
  if (daysSinceAdjusted !== null && daysSinceAdjusted < SETTLE_DAYS) {
    const left = SETTLE_DAYS - daysSinceAdjusted;
    return { status: 'wait', delta: 0, message: `You changed your target ${daysSinceAdjusted === 0 ? 'today' : `${daysSinceAdjusted} day${daysSinceAdjusted === 1 ? '' : 's'} ago`}. Give it about ${left} more day${left === 1 ? '' : 's'} before judging the trend.` };
  }
  const p = rate.pctPerWeek;
  const [lo, hi] =
    goal === 'fat_loss' ? [-1, -0.25] : goal === 'muscle' ? [0.1, 0.5] : goal === 'recomposition' ? [-0.75, 0.25] : [-0.25, 0.25];
  const clampDelta = (d: number) => Math.max(-500, Math.min(500, currentAdjustment + d)) - currentAdjustment;
  if (p < lo) {
    const delta = clampDelta(STEP);
    return { status: delta ? 'adjust' : 'on_track', delta, message: goal === 'fat_loss' ? 'You’re losing faster than a sustainable pace. A little more food helps keep strength and energy up.' : 'Your weight is trending down more than this goal needs.' };
  }
  if (p > hi) {
    const delta = clampDelta(-STEP);
    return { status: delta ? 'adjust' : 'on_track', delta, message: goal === 'muscle' ? 'You’re gaining faster than muscle can be built, so some of it is likely fat.' : goal === 'fat_loss' ? 'Your weight isn’t trending down yet. A slightly smaller intake should get things moving.' : 'Your weight is trending up more than this goal needs.' };
  }
  return { status: 'on_track', delta: 0, message: 'Your trend matches your goal. Keep going.' };
}

export type Insight = { id: string; title: string; body: string };

/** A few deterministic observations from logged data. */
export function insights(p: {
  goal: FitnessGoal | null | undefined;
  weights: DayValue[];
  waists: DayValue[];
  workoutsLast28: number;
  plannedPerWeek: number | null;
  now?: Date;
}): Insight[] {
  const now = p.now ?? new Date();
  const out: Insight[] = [];
  const recent = (xs: DayValue[]) => xs.filter((x) => fromDay(x.day).getTime() >= now.getTime() - WINDOW_DAYS * 86400000);
  const w = recent(p.weights);
  const ws = recent(p.waists);
  if (ws.length >= 2 && w.length >= 2) {
    const waistChange = ws[ws.length - 1].value - ws[0].value;
    const weightChange = w[w.length - 1].value - w[0].value;
    if (waistChange <= -1 && Math.abs(weightChange) <= 0.5) {
      out.push({ id: 'recomp', title: 'Waist down, weight steady', body: 'That usually means you’re losing fat while keeping or building muscle. The scale alone would miss it.' });
    }
  }
  if (p.plannedPerWeek) {
    const planned = p.plannedPerWeek * 4;
    const ratio = p.workoutsLast28 / planned;
    out.push(
      ratio >= 0.9
        ? { id: 'consistency', title: 'Consistency on point', body: `${p.workoutsLast28} workouts in the last 4 weeks against ${planned} planned. This is what drives results.` }
        : { id: 'consistency', title: 'Room to build consistency', body: `${p.workoutsLast28} of ${planned} planned workouts in the last 4 weeks. If your plan feels like too much, fewer days done every week beats more days done sometimes.` },
    );
  }
  const last = p.weights[p.weights.length - 1];
  if ((p.goal === 'fat_loss' || p.goal === 'muscle') && (!last || now.getTime() - fromDay(last.day).getTime() > 7 * 86400000)) {
    out.push({ id: 'log', title: 'Keep your trend fresh', body: 'Log your weight two or three times a week so check-ins can tell how you’re really progressing.' });
  }
  return out;
}
