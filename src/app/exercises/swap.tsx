import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeftRight } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, Field, Header, Loading } from '@/components/form';
import { AppText } from '@/components/ui';
import { EQUIPMENT_LABELS, MUSCLE_LABELS, filterExercises, useExercises, type Exercise } from '@/features/exercises/api';
import { suggestSwaps } from '@/features/exercises/swap';
import { useProfile } from '@/features/profile/api';
import { useWorkoutStore } from '@/features/workout/store';
import { colors } from '@/theme/tokens';

function Row({ e, onPress }: { e: Exercise; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Swap to ${e.name}`} onPress={onPress} className="flex-row items-center gap-3 rounded-2xl border border-line bg-surface p-4 active:bg-raised">
      <View className="flex-1">
        <AppText variant="body" className="font-medium" numberOfLines={1}>{e.name}</AppText>
        <AppText variant="caption">{MUSCLE_LABELS[e.primary_muscle]} · {EQUIPMENT_LABELS[e.equipment]}</AppText>
      </View>
      <ArrowLeftRight color={colors.muted} size={18} />
    </Pressable>
  );
}

/** Replace an exercise in the active workout: suggestions for the same muscles, or search everything. */
export default function SwapExerciseScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const target = useWorkoutStore((s) => s.active?.exercises.find((e) => e.key === key));
  const swap = useWorkoutStore((s) => s.swapExercise);
  const exercises = useExercises();
  const access = useProfile().data?.equipment_access ?? null;
  const [query, setQuery] = useState('');

  const all = useMemo(() => exercises.data ?? [], [exercises.data]);
  const current = all.find((e) => e.id === target?.exerciseId);
  const suggestions = useMemo(
    () => (current ? suggestSwaps(current, all, { access, alternatives: target?.alternatives }) : []),
    [current, all, access, target?.alternatives],
  );
  const searched = useMemo(() => (query.trim() ? filterExercises(all, query, null).filter((e) => e.id !== current?.id).slice(0, 40) : []), [all, query, current]);

  const pick = (e: Exercise) => {
    if (key) swap(key, { id: e.id, name: e.name, kind: e.kind, equipment: e.equipment });
    router.back();
  };

  const list = query.trim() ? searched : suggestions;
  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-ink">
      <View className="w-full max-w-2xl flex-1 self-center px-5">
        <Header title="Swap exercise" />
        {!target ? (
          <EmptyState title="Exercise not found" body="It may have been removed from the workout." />
        ) : exercises.isPending ? (
          <Loading />
        ) : (
          <>
            <AppText variant="label" className="mb-3">
              Replacing <AppText variant="label" className="font-semibold text-fg">{target.name}</AppText>
              {target.sets.some((s) => s.done) ? '. Completed sets stay with it; the rest move to the new exercise.' : '. Your sets and reps carry over.'}
            </AppText>
            <Field value={query} onChangeText={setQuery} placeholder="Search all exercises" autoCorrect={false} />
            <AppText variant="caption" className="mb-2 mt-4 font-semibold uppercase tracking-wider">{query.trim() ? 'Results' : 'Works the same muscles'}</AppText>
            <FlatList
              data={list}
              keyExtractor={(e) => e.id}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-2 pb-10"
              renderItem={({ item }) => <Row e={item} onPress={() => pick(item)} />}
              ListEmptyComponent={<AppText variant="label">{query.trim() ? 'No matches.' : 'No close matches. Search for any exercise above.'}</AppText>}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
