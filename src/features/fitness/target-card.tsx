// Recommended first milestone: current → target, BMI now → projected, timeline, calories and protein,
// and why. Accept, customize or continue without a weight target; nothing is saved until the user taps.
import { router } from 'expo-router';
import { ArrowRight, Sparkles } from 'lucide-react-native';
import { View } from 'react-native';

import { ErrorNote } from '@/components/form';
import { AppText, Button, Card } from '@/components/ui';
import { useUpdateProfile } from '@/features/profile/api';
import { toDay } from '@/lib/dates';
import type { Unit } from '@/lib/fitness';
import { formatWeight } from '@/lib/format';
import type { TargetRecommendation } from '@/lib/target';
import { colors } from '@/theme/tokens';

import type { FitnessSummary } from './model';

function Metric({ label, from, to, sub }: { label: string; from: string; to?: string; sub?: string }) {
  return (
    <View className="min-w-[45%] flex-1 gap-1 rounded-xl bg-raised px-3 py-3">
      <AppText variant="caption">{label}</AppText>
      <View className="flex-row flex-wrap items-center gap-1.5">
        <AppText variant="heading" className={to ? 'text-muted' : undefined}>{from}</AppText>
        {to && (
          <>
            <ArrowRight color={colors.volt} size={14} />
            <AppText variant="heading" className="text-volt">{to}</AppText>
          </>
        )}
      </View>
      {sub && <AppText variant="caption" className="text-muted">{sub}</AppText>}
    </View>
  );
}

/** Saves an accepted target (or a decline) and restarts "since you started" from today's weight. */
function useTargetActions(currentKg: number | null) {
  const update = useUpdateProfile();
  const today = toDay(new Date());
  return {
    update,
    accept: (kg: number) =>
      update.mutate({
        target_weight_kg: kg,
        target_declined_on: null,
        ...(currentKg !== null && { goal_start_weight_kg: Math.round(currentKg * 100) / 100, goal_set_on: today }),
      }),
    decline: () => update.mutate({ target_weight_kg: null, target_declined_on: today }),
  };
}

export function TargetRecommendationCard({ rec, s, unit }: { rec: TargetRecommendation; s: FitnessSummary; unit: Unit }) {
  const { update, accept, decline } = useTargetActions(s.currentKg);
  const kg = (v: number) => `${formatWeight(v, unit)} ${unit}`;
  const customize = () => router.push('/settings/body-profile');
  const nutrition = s.calories && s.macros ? `${s.calories.kcal.toLocaleString('en-US')} kcal · ${s.macros.proteinG} g protein` : null;

  return (
    <Card className="mt-4 gap-4 border-volt/40">
      <View className="flex-row items-center gap-2">
        <Sparkles color={colors.volt} size={18} />
        <AppText variant="caption" className="font-semibold uppercase tracking-wider text-volt">Recommended for you</AppText>
      </View>
      <AppText variant="title" className="text-xl">{rec.headline}</AppText>

      {rec.kind === 'target' && (
        <View className="flex-row flex-wrap gap-2">
          <Metric label="Weight" from={kg(s.currentKg!)} to={kg(rec.targetKg)} sub={`${rec.changeKg < 0 ? '−' : '+'}${formatWeight(Math.abs(rec.changeKg), unit)} ${unit}`} />
          <Metric label="BMI" from={String(rec.bmiNow)} to={String(rec.bmiTarget)} sub="now → projected" />
          {rec.timeline?.weeks && <Metric label="Estimated timeline" from={`${rec.timeline.weeks[0]}–${rec.timeline.weeks[1]} weeks`} sub="at a sustainable pace" />}
          {nutrition && <Metric label="Daily target" from={nutrition} sub="estimated" />}
        </View>
      )}
      {rec.kind === 'maintain' && (
        <View className="flex-row flex-wrap gap-2">
          <Metric label="Target weight" from={kg(rec.targetKg)} sub="stay within about ±1 kg" />
          <Metric label="BMI" from={String(rec.bmiNow)} sub="current" />
          {nutrition && <Metric label="Daily target" from={nutrition} sub="estimated" />}
        </View>
      )}
      {rec.kind === 'performance' && nutrition && (
        <View className="flex-row flex-wrap gap-2">
          <Metric label="Daily target" from={nutrition} sub="estimated" />
          {rec.bmiNow !== null && <Metric label="BMI" from={String(rec.bmiNow)} sub="current" />}
        </View>
      )}

      <View className="gap-1.5">
        {rec.reasons.map((r) => (
          <View key={r} className="flex-row gap-2">
            <AppText variant="label" className="text-volt">•</AppText>
            <AppText variant="label" className="flex-1">{r}</AppText>
          </View>
        ))}
      </View>

      {update.error && <ErrorNote message="Couldn't save. Try again." />}
      {rec.kind === 'target' || rec.kind === 'maintain' ? (
        <View className="gap-2">
          <Button title={update.isPending ? 'Saving…' : 'Accept recommended goal'} onPress={() => accept(rec.targetKg)} disabled={update.isPending} />
          <Button title="Customize my target" variant="secondary" onPress={customize} />
          <Button title="Continue without a weight target" variant="ghost" onPress={decline} disabled={update.isPending} />
        </View>
      ) : rec.kind === 'performance' ? (
        <View className="gap-2">
          <Button title={update.isPending ? 'Saving…' : 'Continue without a weight target'} onPress={decline} disabled={update.isPending} />
          <Button title="Customize my target" variant="secondary" onPress={customize} />
        </View>
      ) : (
        rec.missing.length > 0 && <Button title="Add details" variant="secondary" onPress={customize} />
      )}
      <AppText variant="caption" className="text-muted">A starting point, not a prescription. You can change or remove it any time.</AppText>
    </Card>
  );
}

/** When an accepted target no longer matches the recommendation (profile changed), offer the update. */
export function UpdatedSuggestion({ rec, currentKg, unit }: { rec: Extract<TargetRecommendation, { targetKg: number }>; currentKg: number | null; unit: Unit }) {
  const { update, accept } = useTargetActions(currentKg);
  return (
    <View className="gap-2 rounded-xl border border-volt/30 bg-volt/5 p-3">
      <AppText variant="label" className="text-fg">
        Based on your updated profile, Gymly now suggests {formatWeight(rec.targetKg, unit)} {unit}. Your current target stays until you change it.
      </AppText>
      <Button title={`Use ${formatWeight(rec.targetKg, unit)} ${unit}`} variant="ghost" className="min-h-[36px] self-start px-0" disabled={update.isPending} onPress={() => accept(rec.targetKg)} />
    </View>
  );
}

/** For users who skipped a weight target: a quiet way back to the recommendation. */
export function ShowRecommendationLink() {
  const update = useUpdateProfile();
  return <Button title="Get a recommended target" variant="ghost" className="self-start" disabled={update.isPending} onPress={() => update.mutate({ target_declined_on: null })} />;
}
