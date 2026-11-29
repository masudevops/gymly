// Phase 3 dashboard sections: weight check-in with an optional calorie tweak, a sample day of eating,
// and a few insights from logged data. Nothing changes without the user tapping Apply.
import { ChevronDown, ChevronUp, Lightbulb, RefreshCcw, Utensils } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ErrorNote } from '@/components/form';
import { AppText, Button, Card } from '@/components/ui';
import { useUpdateProfile } from '@/features/profile/api';
import { useBodyMeasurements, useTrainingDays } from '@/features/progress/api';
import { checkIn, insights, MIN_SPAN_DAYS, weeklyRate } from '@/lib/adaptive';
import type { FitnessGoal } from '@/lib/body';
import type { DayValue } from '@/lib/body-trends';
import { fromDay, toDay } from '@/lib/dates';
import { formatWeight } from '@/lib/format';
import { sampleDay } from '@/lib/meals';
import { colors } from '@/theme/tokens';

function Shell({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <Card className="mt-4 gap-4">
      <View className="flex-row items-center gap-2">
        {icon}
        <AppText variant="heading">{title}</AppText>
      </View>
      {children}
    </Card>
  );
}

const useSeries = () => {
  const body = useBodyMeasurements();
  const rows = body.data ?? [];
  const weights: DayValue[] = rows.filter((m) => m.weight_kg !== null).map((m) => ({ day: m.measured_on, value: Number(m.weight_kg) }));
  const waists: DayValue[] = rows.filter((m) => m.waist_cm !== null).map((m) => ({ day: m.measured_on, value: Number(m.waist_cm) }));
  return { weights, waists };
};

/** Compares the last 4 weeks of weigh-ins with the goal and offers a ±150 kcal tweak. */
export function CheckInSection({ goal, adjustment, adjustedOn, unit, now }: { goal: FitnessGoal | null; adjustment: number; adjustedOn: string | null; unit: 'kg' | 'lb'; now: number }) {
  const { weights } = useSeries();
  const update = useUpdateProfile();
  const rate = weeklyRate(weights, new Date(now));
  const sinceAdjusted = adjustedOn ? Math.max(0, Math.floor((now - fromDay(adjustedOn).getTime()) / 86400000)) : null;
  const result = rate ? checkIn(goal, rate, adjustment, sinceAdjusted) : null;
  const firstRecent = weights.find((w) => fromDay(w.day).getTime() >= now - 28 * 86400000);
  const loggedDays = firstRecent ? Math.round((now - fromDay(firstRecent.day).getTime()) / 86400000) : 0;

  return (
    <Shell icon={<RefreshCcw color={colors.iris} size={18} />} title="Check-in">
      {!rate || !result ? (
        <AppText variant="label">
          Log your weight two or three times a week. After about {MIN_SPAN_DAYS / 7} weeks, Gymly compares your trend with your goal and suggests small calorie tweaks.
          {loggedDays > 0 ? ` You're ${Math.min(loggedDays, MIN_SPAN_DAYS)} of ${MIN_SPAN_DAYS} days in.` : ''}
        </AppText>
      ) : (
        <>
          <AppText variant="label" className="text-fg">
            Last {rate.days} days: {rate.kgPerWeek >= 0 ? '+' : '−'}
            {formatWeight(Math.abs(rate.kgPerWeek), unit)} {unit} a week ({rate.pctPerWeek >= 0 ? '+' : '−'}
            {Math.abs(rate.pctPerWeek).toFixed(1)}% of body weight), from {rate.entries} weigh-ins.
          </AppText>
          <AppText variant="label">{result.message}</AppText>
          {result.status === 'adjust' && (
            <Button
              title={update.isPending ? 'Saving…' : `Apply ${result.delta > 0 ? '+' : '−'}${Math.abs(result.delta)} kcal a day`}
              variant="secondary"
              disabled={update.isPending}
              onPress={() => update.mutate({ calorie_adjustment: adjustment + result.delta, calorie_adjusted_on: toDay(new Date(now)) })}
            />
          )}
          {update.error && <ErrorNote message="Couldn't save. Try again." />}
          <AppText variant="caption" className="text-muted">
            Based on a trend line through your weigh-ins, so one heavy or light day won’t swing it. Give any change 2–3 weeks before judging it.
          </AppText>
        </>
      )}
    </Shell>
  );
}

/** "Includes your −150 kcal adjustment · Reset" under the nutrition targets. */
export function AdjustmentNote({ adjustment }: { adjustment: number }) {
  const update = useUpdateProfile();
  if (!adjustment) return null;
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <AppText variant="label" className="flex-1">
        Includes your {adjustment > 0 ? '+' : '−'}{Math.abs(adjustment)} kcal check-in adjustment.
      </AppText>
      <Button title="Reset" variant="ghost" className="min-h-[36px] px-3" disabled={update.isPending} onPress={() => update.mutate({ calorie_adjustment: 0, calorie_adjusted_on: null })} />
    </View>
  );
}

/** A flexible sample day, collapsed by default. */
export function SampleDay({ kcal, proteinG }: { kcal: number; proteinG: number }) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <Shell icon={<Utensils color={colors.iris} size={18} />} title="Sample day">
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} className="-mx-1 flex-row items-center gap-1 self-start rounded-lg px-1 py-1 active:bg-raised">
        <AppText variant="label" className="font-semibold text-volt">{open ? 'Hide sample day' : 'Show a sample day'}</AppText>
        <Chevron color={colors.volt} size={16} />
      </Pressable>
      {open && (
        <View className="gap-4">
          {sampleDay(kcal, proteinG).map((m) => (
            <View key={m.name} className="gap-1.5">
              <View className="flex-row items-baseline justify-between">
                <AppText variant="heading" className="text-base">{m.name}</AppText>
                <AppText variant="label">~{m.kcal} kcal · {m.proteinG} g protein</AppText>
              </View>
              {m.ideas.map((idea) => (
                <View key={idea} className="flex-row gap-2 pl-1">
                  <AppText variant="label" className="text-volt">•</AppText>
                  <AppText variant="label" className="flex-1">{idea}</AppText>
                </View>
              ))}
            </View>
          ))}
          <AppText variant="caption" className="text-muted">
            Mix and match, and swap in foods you enjoy that suit your culture, budget and diet. Hitting your protein and roughly your calories matters more than any specific meal.
          </AppText>
        </View>
      )}
    </Shell>
  );
}

/** Deterministic observations from logged weight, waist and workouts. */
export function InsightsSection({ goal, plannedPerWeek, now }: { goal: FitnessGoal | null; plannedPerWeek: number | null; now: number }) {
  const { weights, waists } = useSeries();
  const days = useTrainingDays(5);
  const workoutsLast28 = (days.data ?? []).filter((d) => fromDay(d.day).getTime() >= now - 28 * 86400000).reduce((n, d) => n + Number(d.workouts), 0);
  const list = insights({ goal, weights, waists, workoutsLast28, plannedPerWeek, now: new Date(now) });
  if (list.length === 0 || days.isPending) return null;
  return (
    <Shell icon={<Lightbulb color={colors.iris} size={18} />} title="Insights">
      {list.map((i) => (
        <View key={i.id} className="gap-0.5">
          <AppText variant="label" className="font-semibold text-fg">{i.title}</AppText>
          <AppText variant="label">{i.body}</AppText>
        </View>
      ))}
    </Shell>
  );
}
