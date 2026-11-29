// Progress tab "Body" card: weight trend, weekly average, goal progress, BMI and waist.
import { router } from 'expo-router';
import { Scale } from 'lucide-react-native';
import { View } from 'react-native';

import { LineChart } from '@/components/charts';
import { AppText, Button, Card } from '@/components/ui';
import { useBodyMeasurements } from '@/features/progress/api';
import { bmiSeries, changeOver, weeklyAverages, type DayValue } from '@/lib/body-trends';
import { fromDay } from '@/lib/dates';
import { formatWeight } from '@/lib/format';
import { colors } from '@/theme/tokens';

import { useFitness } from './api';
import { StatTile, WeightGoalBar } from './components';

const signed = (n: number, text: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${text}`;

export function BodyProgressCard({ now }: { now: number }) {
  const body = useBodyMeasurements();
  const { profile, summary } = useFitness();
  const unit = profile?.unit ?? 'kg';
  const today = new Date(now);
  const rows = body.data ?? [];
  const weights: DayValue[] = rows.filter((m) => m.weight_kg !== null).map((m) => ({ day: m.measured_on, value: Number(m.weight_kg) }));
  const waists: DayValue[] = rows.filter((m) => m.waist_cm !== null).map((m) => ({ day: m.measured_on, value: Number(m.waist_cm) }));
  const latest = weights[weights.length - 1];
  const change30 = changeOver(weights, 30, today);
  const week = weeklyAverages(weights, today);
  const bmis = bmiSeries(weights, summary?.heightCm ?? null);
  const bmiChange = changeOver(bmis, 30, today);
  const waistLatest = waists[waists.length - 1];
  const waistChange = changeOver(waists, 30, today);
  const wUnit = unit === 'kg' ? 'cm' : 'in';
  const waistFmt = (cm: number) => String(Math.round((unit === 'kg' ? cm : cm / 2.54) * 10) / 10);
  const kg = (v: number) => formatWeight(Math.abs(v), unit);

  return (
    <Card className="mt-8 gap-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Scale color={colors.iris} size={18} />
          <AppText variant="heading">Body</AppText>
        </View>
        <Button title={latest ? 'Log' : 'Log weight'} variant="ghost" onPress={() => router.push('/body-weight')} className="min-h-[40px] px-3" />
      </View>
      {latest ? (
        <>
          <View className="flex-row items-baseline gap-3">
            <AppText variant="stat">{formatWeight(latest.value, unit)} {unit}</AppText>
            {change30 !== null && (
              <AppText variant="label" className="text-muted">
                {kg(change30) === '0' ? '0' : signed(change30, kg(change30))} {unit} in 30 days
              </AppText>
            )}
          </View>
          <View className="flex-row flex-wrap gap-2">
            {week.thisWeek !== null && (
              <StatTile
                label="Weekly average"
                value={`${formatWeight(week.thisWeek, unit)} ${unit}`}
                sub={week.change !== null ? `${signed(week.change, kg(week.change))} vs last week` : 'this week'}
              />
            )}
            {summary?.bmi != null && <StatTile label="BMI" value={String(summary.bmi)} sub={bmiChange !== null ? `${signed(bmiChange, Math.abs(bmiChange).toFixed(1))} in 30 days` : undefined} />}
            {waistLatest && (
              <StatTile
                label="Waist"
                value={`${waistFmt(waistLatest.value)} ${wUnit}`}
                sub={waistChange !== null ? `${signed(waistChange, waistFmt(Math.abs(waistChange)))} in 30 days` : undefined}
              />
            )}
          </View>
          {summary && summary.targetKg !== null && (
            <View className="gap-2">
              <AppText variant="label">Goal progress</AppText>
              <WeightGoalBar startKg={summary.startKg} currentKg={summary.currentKg} targetKg={summary.targetKg} unit={unit} />
            </View>
          )}
          {weights.length > 1 && (
            <LineChart
              height={120}
              color={colors.iris}
              accessibilityLabel="Body weight trend"
              format={(v) => formatWeight(v, unit)}
              data={weights.map((m) => ({ x: fromDay(m.day).getTime(), y: m.value }))}
            />
          )}
          <AppText variant="caption" className="text-muted">
            Scale weight swings day to day. Weekly averages, your waist, strength gains and consistency tell the real story.
          </AppText>
        </>
      ) : (
        <AppText variant="label">Track your weight and waist to see the trend alongside your training.</AppText>
      )}
    </Card>
  );
}
