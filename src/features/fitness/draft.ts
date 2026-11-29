// Form state for the body profile, kept as text in the user's display units until saved.
import { ageFrom, cmToFtIn, ftInToCm, type ActivityLevel, type Sex } from '@/lib/body';
import { displayToKg, type Unit } from '@/lib/fitness';
import { formatWeight, parseNumber } from '@/lib/format';

export type BodyDraft = {
  age: string;
  sex: Sex | null;
  heightCm: string;
  heightFt: string;
  heightIn: string;
  weight: string;
  activity: ActivityLevel | null;
};

export const emptyDraft: BodyDraft = { age: '', sex: null, heightCm: '', heightFt: '', heightIn: '', weight: '', activity: null };

export function draftFrom(
  p: { birth_year: number | null; sex: Sex | null; height_cm: number | string | null; activity_level: ActivityLevel | null },
  latestKg: number | null,
  unit: Unit,
  now = new Date(),
): BodyDraft {
  const age = ageFrom(p.birth_year, now);
  const cm = p.height_cm === null ? null : Number(p.height_cm);
  const ftIn = cm === null ? null : cmToFtIn(cm);
  return {
    age: age === null ? '' : String(age),
    sex: p.sex,
    heightCm: cm === null ? '' : String(Math.round(cm)),
    heightFt: ftIn ? String(ftIn.ft) : '',
    heightIn: ftIn ? String(ftIn.inch) : '',
    weight: latestKg === null ? '' : formatWeight(latestKg, unit),
    activity: p.activity_level,
  };
}

/** Parsed values in canonical units; blanks become null. NaN-ish input becomes NaN so validation can flag it. */
export function parseDraft(d: BodyDraft, unit: Unit) {
  const n = (t: string) => (t.trim() === '' ? null : (parseNumber(t) ?? NaN));
  const age = n(d.age);
  let heightCm: number | null;
  if (unit === 'kg') heightCm = n(d.heightCm);
  else {
    const ft = n(d.heightFt);
    const inch = n(d.heightIn);
    heightCm = ft === null && inch === null ? null : Number.isNaN(ft) || Number.isNaN(inch) ? NaN : ftInToCm(ft ?? 0, inch ?? 0);
  }
  const w = n(d.weight);
  return { age, heightCm, weightKg: w === null || Number.isNaN(w) ? w : displayToKg(w, unit), sex: d.sex, activity: d.activity };
}
