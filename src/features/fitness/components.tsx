// Fitness dashboard building blocks. Actual (recorded) progress is solid volt; projections are dashed
// and labelled as such, so the two are never confused.
import { router } from 'expo-router';
import { ChevronRight, Target } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { AppText, Card } from '@/components/ui';
import { BMI_BANDS, type BmiCategory } from '@/lib/body';
import { cn } from '@/lib/cn';
import type { Unit } from '@/lib/fitness';
import { formatWeight } from '@/lib/format';
import { colors } from '@/theme/tokens';

import { goalProgress, goalTitle, type FitnessSummary } from './model';

const w = (kg: number | null, unit: Unit) => (kg === null ? '—' : `${formatWeight(kg, unit)} ${unit}`);

export function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View className="min-w-[30%] flex-1 gap-0.5 rounded-xl bg-raised px-3 py-3">
      <AppText variant="caption">{label}</AppText>
      <AppText variant="heading">{value}</AppText>
      {sub && <AppText variant="caption" className="text-muted">{sub}</AppText>}
    </View>
  );
}

/** Start → current → target: solid fill for progress made so far, dashed track for what's still ahead. */
export function WeightGoalBar({ startKg, currentKg, targetKg, unit }: { startKg: number | null; currentKg: number | null; targetKg: number | null; unit: Unit }) {
  const progress = goalProgress(startKg, currentKg, targetKg);
  if (progress === null) return null;
  const pct = Math.round(progress * 100);
  return (
    <View accessible accessibilityLabel={`Goal progress ${pct}%: from ${w(startKg, unit)} to ${w(targetKg, unit)}, now ${w(currentKg, unit)}`} className="gap-2">
      <View className="h-3 flex-row overflow-hidden rounded-full border border-dashed border-faint">
        <View className="h-full rounded-full bg-volt" style={{ width: `${pct}%` }} />
      </View>
      <View className="flex-row justify-between">
        <AppText variant="caption">Start {w(startKg, unit)}</AppText>
        <AppText variant="caption" className="font-semibold text-volt">{pct}% there</AppText>
        <AppText variant="caption">Target {w(targetKg, unit)}</AppText>
      </View>
    </View>
  );
}

const BAND_COLORS: Record<BmiCategory, string> = { underweight: colors.iris, healthy: colors.success, overweight: colors.warning, obese: colors.danger };
const SCALE = { min: 15, max: 40 };

/** Horizontal BMI scale with a marker; the category is also written out, so color isn't the only cue. */
export function BmiScale({ value }: { value: number }) {
  const pos = (v: number) => ((Math.min(SCALE.max, Math.max(SCALE.min, v)) - SCALE.min) / (SCALE.max - SCALE.min)) * 100;
  return (
    <View aria-hidden className="gap-1.5">
      <View className="relative h-5 justify-center">
        <View className="h-2 flex-row overflow-hidden rounded-full">
          {BMI_BANDS.map((b) => (
            <View key={b.category} style={{ width: `${pos(Math.min(b.to, SCALE.max)) - pos(Math.max(b.from, SCALE.min))}%`, backgroundColor: BAND_COLORS[b.category], opacity: 0.55 }} />
          ))}
        </View>
        <View className="absolute h-5 w-1.5 rounded-full bg-fg" style={{ left: `${pos(value)}%`, marginLeft: -3 }} />
      </View>
      {/* Ticks sit at their real positions (the bands aren't evenly sized). */}
      <View className="relative h-4">
        {[15, 18.5, 25, 30, 40].map((t, i, all) => (
          <AppText
            key={t}
            variant="caption"
            className="absolute w-10 text-faint"
            style={{ left: `${pos(t)}%`, marginLeft: i === 0 ? 0 : i === all.length - 1 ? -40 : -20, textAlign: i === 0 ? 'left' : i === all.length - 1 ? 'right' : 'center' }}
          >
            {t}
          </AppText>
        ))}
      </View>
    </View>
  );
}

export function MacroBar({ label, grams, kcalPerGram, total }: { label: string; grams: number; kcalPerGram: number; total: number }) {
  const share = total > 0 ? (grams * kcalPerGram) / total : 0;
  return (
    <View className="gap-1">
      <View className="flex-row justify-between">
        <AppText variant="label" className="text-fg">{label}</AppText>
        <AppText variant="label"><AppText variant="label" className="font-semibold text-fg">{grams} g</AppText> · {Math.round(share * 100)}%</AppText>
      </View>
      <View className="h-2 overflow-hidden rounded-full bg-raised">
        <View className="h-2 rounded-full bg-volt" style={{ width: `${Math.round(share * 100)}%` }} />
      </View>
    </View>
  );
}

/** Profile summary: goal, weight vs target and the headline numbers. Opens the full dashboard. */
export function FitnessGoalsCard({ s, goal, unit, className }: { s: FitnessSummary; goal: Parameters<typeof goalTitle>[0]; unit: Unit; className?: string }) {
  const empty = !goal && s.currentKg === null && s.heightCm === null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={empty ? 'Set up your fitness goals' : 'My fitness goals'}
      onPress={() => router.push(empty ? '/settings/body-profile' : '/fitness')}
      className={cn('active:opacity-80', className)}
    >
      <Card className="gap-3">
        <View className="flex-row items-center gap-2">
          <Target color={colors.volt} size={18} />
          <AppText variant="heading" className="flex-1">My fitness goals</AppText>
          <ChevronRight color={colors.faint} size={20} />
        </View>
        {empty ? (
          <AppText variant="label">Set a goal and add your body details to see your BMI, calorie and protein targets.</AppText>
        ) : (
          <>
            <AppText variant="caption" className="font-semibold uppercase tracking-wider text-volt">{goalTitle(goal)}</AppText>
            <View className="flex-row flex-wrap gap-2">
              <StatTile label="Current" value={w(s.currentKg, unit)} />
              <StatTile label="Target" value={w(s.targetKg, unit)} />
              <StatTile label={s.calories ? 'Calories' : 'BMI'} value={s.calories ? `${s.calories.kcal.toLocaleString('en-US')}` : s.bmi !== null ? String(s.bmi) : '—'} sub={s.calories ? 'kcal/day, est.' : undefined} />
            </View>
            <WeightGoalBar startKg={s.startKg} currentKg={s.currentKg} targetKg={s.targetKg} unit={unit} />
          </>
        )}
      </Card>
    </Pressable>
  );
}
