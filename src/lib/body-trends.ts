// Trends over logged body measurements (weight and waist). Days are local YYYY-MM-DD strings.
import { bmi } from './body';
import { addDays, startOfWeek, toDay } from './dates';

export type DayValue = { day: string; value: number };

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Average of entries in this calendar week (Mon–Sun) and the previous one. Smooths daily water swings. */
export function weeklyAverages(entries: DayValue[], now = new Date()) {
  const thisStart = toDay(startOfWeek(now));
  const lastStart = toDay(addDays(startOfWeek(now), -7));
  const thisWeek = avg(entries.filter((e) => e.day >= thisStart).map((e) => e.value));
  const lastWeek = avg(entries.filter((e) => e.day >= lastStart && e.day < thisStart).map((e) => e.value));
  return { thisWeek, lastWeek, change: thisWeek !== null && lastWeek !== null ? thisWeek - lastWeek : null };
}

/** Change between the first and last entry within the last `days` days (null with fewer than two). */
export function changeOver(entries: DayValue[], days: number, now = new Date()) {
  const from = toDay(addDays(now, -days));
  const recent = entries.filter((e) => e.day >= from);
  return recent.length < 2 ? null : recent[recent.length - 1].value - recent[0].value;
}

/** BMI for each weight entry at the current height. */
export function bmiSeries(weights: DayValue[], heightCm: number | null): DayValue[] {
  if (heightCm === null) return [];
  return weights.flatMap((w) => {
    const b = bmi(w.value, heightCm);
    return b === null ? [] : [{ day: w.day, value: b }];
  });
}
