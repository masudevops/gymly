// Progress → Muscle heatmap: front/back figures shaded by this week's (or last week's) working sets.
import { useState } from 'react';
import { View } from 'react-native';

import { Segmented } from '@/components/form';
import { HEAT_COLORS, MuscleHeatmap } from '@/components/muscle-map';
import { AppText, Card } from '@/components/ui';
import { ALL_REGIONS, HEAT_BANDS, heatTier, REGION_LABELS, regionList, regionVolume, type MuscleRegion } from '@/features/exercises/muscles';
import { startOfWeek, toDay } from '@/lib/dates';

import { useWeeklyExerciseSets } from './api';

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function MuscleHeatmapCard() {
  const rows = useWeeklyExerciseSets(2);
  const [week, setWeek] = useState<'this' | 'last'>('this');
  const [thisStart] = useState(() => toDay(startOfWeek(new Date()))); // captured once: render stays pure
  const picked = (rows.data ?? []).filter((r) => (week === 'this' ? r.week_start >= thisStart : r.week_start < thisStart));
  const volume = regionVolume(picked);
  const tiers: Partial<Record<MuscleRegion, number>> = {};
  for (const [r, v] of volume) tiers[r] = heatTier(v);
  const ranked = [...volume.entries()].sort((a, b) => b[1] - a[1]);
  const untrained = ALL_REGIONS.filter((r) => !volume.has(r));
  const summary = ranked.length ? ranked.map(([r, v]) => `${REGION_LABELS[r]} ${fmt(v)}`).join(', ') : 'No working sets';

  return (
    <Card className="mt-4 gap-4">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View>
          <AppText variant="heading">Muscle heatmap</AppText>
          <AppText variant="caption">Working sets per muscle</AppText>
        </View>
        <Segmented label="Week" value={week} onChange={setWeek} options={[{ value: 'this', label: 'This week' }, { value: 'last', label: 'Last week' }]} />
      </View>
      <MuscleHeatmap tiers={tiers} label={`Muscle heatmap, ${week === 'this' ? 'this' : 'last'} week. ${summary}.`} />
      <View className="flex-row flex-wrap gap-x-4 gap-y-1.5">
        {HEAT_BANDS.map((b) => (
          <View key={b.tier} className="flex-row items-center gap-1.5">
            <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: HEAT_COLORS[b.tier - 1] }} />
            <AppText variant="caption">{b.label}</AppText>
          </View>
        ))}
      </View>
      {ranked.length > 0 && (
        <AppText variant="label">
          <AppText variant="label" className="font-semibold text-fg">Most trained: </AppText>
          {ranked.slice(0, 5).map(([r, v]) => `${REGION_LABELS[r]} (${fmt(v)})`).join(', ')}
        </AppText>
      )}
      {untrained.length > 0 && untrained.length < ALL_REGIONS.length && (
        <AppText variant="label">
          <AppText variant="label" className="font-semibold text-fg">Not trained {week === 'this' ? 'yet this week' : 'last week'}: </AppText>
          {regionList(untrained)}
        </AppText>
      )}
      {ranked.length === 0 && <AppText variant="label">No working sets {week === 'this' ? 'yet this week' : 'last week'}.</AppText>}
      <AppText variant="caption" className="text-muted">
        A rough guide to training balance, not a measure of growth or recovery. Secondary muscles count as half a set.
      </AppText>
    </Card>
  );
}
