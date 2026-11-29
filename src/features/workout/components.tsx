import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { ArrowLeftRight, Check, ChevronDown, ChevronUp, Disc3, Flame, Info, Link2, Minus, Plus, Timer, Trash2, TrendingDown, TrendingUp, Unlink, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';

import { IconButton } from '@/components/form';
import { AppText } from '@/components/ui';
import { cn } from '@/lib/cn';
import { displayToKg, type Unit } from '@/lib/fitness';
import { formatClock, formatWeight, parseNumber } from '@/lib/format';
import { formatPlates, platesPerSide } from '@/lib/plates';
import { warmupSets } from '@/lib/warmup';
import { colors } from '@/theme/tokens';

import type { LastSet } from './api';
import { isSetComplete, type SetEntry, type SupersetInfo, type WorkoutExercise } from './model';
import { canApply, formatLast, formatSuggestion, type Hint } from './overload';
import { useWorkoutStore } from './store';

const haptic = (style: 'light' | 'success' | 'warning') => {
  if (Platform.OS === 'web') return;
  if (style === 'light') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  else Haptics.notificationAsync(style === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
};

/** Re-renders every second while mounted. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * Numeric cell that keeps the raw text while typing (so "102." or "" don't get reformatted mid-edit)
 * and resyncs from the store when not focused.
 */
export function NumberCell({ value, onChange, placeholder, done, label }: { value: string; onChange: (n: number | null) => void; placeholder?: string; done: boolean; label: string }) {
  const [text, setText] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value);
  }, [value]);
  return (
    <TextInput
      accessibilityLabel={label}
      value={text}
      onChangeText={(t) => {
        setText(t);
        onChange(parseNumber(t));
      }}
      onFocus={() => (focused.current = true)}
      onBlur={() => {
        focused.current = false;
        setText(value);
      }}
      placeholder={placeholder}
      placeholderTextColor={colors.faint}
      keyboardType="decimal-pad"
      inputMode="decimal"
      selectTextOnFocus
      // min-w-0 + basis-0: browsers give <input> an intrinsic ~20ch width that otherwise overflows the row on web.
      className={cn('h-11 min-w-0 flex-1 basis-0 rounded-lg text-center font-semibold text-base', done ? 'bg-transparent text-fg' : 'bg-raised text-fg')}
    />
  );
}

function previousLabel(kind: WorkoutExercise['kind'], prev: LastSet | undefined, unit: Unit) {
  if (!prev) return '—';
  if (kind === 'duration') return prev.duration_seconds ? formatClock(prev.duration_seconds) : '—';
  if (kind === 'reps_only') return prev.reps ? `${prev.reps}` : '—';
  return prev.weight_kg !== null && prev.reps ? `${formatWeight(prev.weight_kg, unit)}×${prev.reps}` : '—';
}

function SetRow({
  exercise,
  set,
  index,
  workingIndex,
  previous,
  unit,
  restSeconds,
  restAfter,
}: {
  exercise: WorkoutExercise;
  set: SetEntry;
  index: number;
  workingIndex: number;
  previous: LastSet | undefined;
  unit: Unit;
  restSeconds: number;
  /** False inside a superset until its last exercise: you move straight to the next exercise. */
  restAfter: boolean;
}) {
  const updateSet = useWorkoutStore((s) => s.updateSet);
  const removeSet = useWorkoutStore((s) => s.removeSet);
  const startRest = useWorkoutStore((s) => s.startRest);
  const patch = (p: Partial<SetEntry>) => updateSet(exercise.key, set.key, p);
  const complete = isSetComplete(exercise.kind, set);

  const toggleDone = () => {
    if (set.done) return patch({ done: false });
    // Tapping done on an empty row copies last time's numbers (common "same as last time" flow).
    if (!complete && previous) {
      const filled = { weightKg: previous.weight_kg, reps: previous.reps, durationSeconds: previous.duration_seconds };
      if (!isSetComplete(exercise.kind, { ...set, ...filled })) return haptic('warning');
      patch({ ...filled, done: true });
    } else if (!complete) {
      return haptic('warning');
    } else {
      patch({ done: true });
    }
    haptic('success');
    if (!set.isWarmup && restAfter) startRest(restSeconds);
  };

  return (
    <View className={cn('flex-row items-center gap-2 rounded-xl px-2 py-1', set.done && 'bg-success/10')}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={set.isWarmup ? 'Warm-up set. Tap to make it a working set' : `Set ${workingIndex}. Tap to mark as warm-up`}
        onPress={() => patch({ isWarmup: !set.isWarmup })}
        onLongPress={() => removeSet(exercise.key, set.key)}
        className="h-11 w-9 items-center justify-center rounded-lg active:bg-raised"
      >
        <AppText variant="label" className={cn('font-bold', set.isWarmup ? 'text-warning' : 'text-fg')}>
          {set.isWarmup ? 'W' : workingIndex}
        </AppText>
      </Pressable>
      <AppText variant="caption" className="w-20 text-center" numberOfLines={1}>
        {previousLabel(exercise.kind, previous, unit)}
      </AppText>
      {exercise.kind === 'weight_reps' && (
        <NumberCell
          label={`Set ${index + 1} weight`}
          value={formatWeight(set.weightKg, unit)}
          onChange={(n) => patch({ weightKg: n === null ? null : displayToKg(n, unit) })}
          placeholder={previous?.weight_kg != null ? formatWeight(previous.weight_kg, unit) : unit}
          done={set.done}
        />
      )}
      {exercise.kind === 'duration' ? (
        <NumberCell
          label={`Set ${index + 1} seconds`}
          value={set.durationSeconds?.toString() ?? ''}
          onChange={(n) => patch({ durationSeconds: n === null ? null : Math.round(n) })}
          placeholder={previous?.duration_seconds?.toString() ?? 'sec'}
          done={set.done}
        />
      ) : (
        <NumberCell
          label={`Set ${index + 1} reps`}
          value={set.reps?.toString() ?? ''}
          onChange={(n) => patch({ reps: n === null ? null : Math.round(n) })}
          placeholder={previous?.reps?.toString() ?? 'reps'}
          done={set.done}
        />
      )}
      <Pressable
        accessibilityRole="checkbox"
        aria-checked={set.done}
        accessibilityLabel={`Complete set ${index + 1}`}
        onPress={toggleDone}
        className={cn('h-11 w-11 items-center justify-center rounded-lg', set.done ? 'bg-success' : 'bg-raised active:bg-line')}
      >
        <Check color={set.done ? colors.ink : colors.muted} size={20} strokeWidth={3} />
      </Pressable>
    </View>
  );
}

/**
 * Numbers working sets 1..n (warm-ups shown as "W") and pairs each set with last time's set
 * of the same type and order, so "previous" lines up even when warm-ups were added or removed.
 */
function numberSets(sets: SetEntry[], previous: LastSet[]) {
  const workingPrev = previous.filter((p) => !p.is_warmup);
  const warmPrev = previous.filter((p) => p.is_warmup);
  let working = 0;
  let warm = 0;
  return sets.map((set, index) => {
    const prev = set.isWarmup ? warmPrev[warm++] : workingPrev[working++];
    return { set, index, workingIndex: working, previous: prev };
  });
}

/** One-line progression hint under the exercise name. Tapping fills unticked working sets; nothing else changes. */
function HintLine({ exercise, hint, unit }: { exercise: WorkoutExercise; hint: Hint; unit: Unit }) {
  const apply = useWorkoutStore((s) => s.applySuggestion);
  const { suggestion } = hint;
  const Icon = suggestion.kind === 'deload' ? TrendingDown : TrendingUp;
  const text = `Last: ${formatLast(exercise.kind, hint.last, unit)} → ${formatSuggestion(suggestion, unit)}`;
  const body = (
    <>
      <Icon color={suggestion.kind === 'deload' ? colors.warning : colors.volt} size={16} />
      <AppText variant="caption" className="flex-1 text-muted">{text}</AppText>
      {canApply(suggestion) && <AppText variant="caption" className="font-semibold text-volt">Apply</AppText>}
    </>
  );
  const box = 'mb-2 flex-row items-center gap-2 rounded-lg px-2 py-1.5';
  if (!canApply(suggestion)) return <View className={box}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}. Apply to sets not yet completed`}
      onPress={() => {
        apply(exercise.key, { weightKg: suggestion.weightKg, reps: suggestion.reps });
        haptic('light');
      }}
      className={cn(box, 'bg-raised active:bg-line')}
    >
      {body}
    </Pressable>
  );
}

function Pill({ icon, label, onPress, active }: { icon: React.ReactNode; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={cn('h-9 flex-row items-center gap-1.5 rounded-full border px-3', active ? 'border-volt bg-volt/10' : 'border-line bg-raised active:bg-line')}
    >
      {icon}
      <AppText variant="caption" className="font-semibold text-fg">{label}</AppText>
    </Pressable>
  );
}

/**
 * Quick tools under the exercise name: swap it, see plates per side (barbell lifts) and add a warm-up ramp
 * (weighted exercises with a known working weight and no warm-ups yet).
 */
function ExerciseTools({ exercise, previous, unit, superset, hasNext }: { exercise: WorkoutExercise; previous: LastSet[] | undefined; unit: Unit; superset: SupersetInfo; hasNext: boolean }) {
  const addWarmups = useWorkoutStore((s) => s.addWarmups);
  const link = useWorkoutStore((s) => s.linkWithNext);
  const unlink = useWorkoutStore((s) => s.unlinkSuperset);
  const [showPlates, setShowPlates] = useState(false);
  const barbell = exercise.equipment === 'barbell';
  const weighted = exercise.kind === 'weight_reps';
  // Working weight: the next unticked working set, else last time's heaviest working set.
  const nextSet = exercise.sets.find((s) => !s.isWarmup && !s.done && s.weightKg);
  const lastTop = Math.max(0, ...(previous ?? []).filter((p) => !p.is_warmup).map((p) => Number(p.weight_kg ?? 0)));
  const workKg = nextSet?.weightKg ?? (lastTop > 0 ? lastTop : null);
  const ramp = weighted && workKg && !exercise.sets.some((s) => s.isWarmup) ? warmupSets(workKg, unit, barbell) : [];
  const total = workKg === null ? null : Number(formatWeight(workKg, unit));
  const load = barbell && total !== null ? platesPerSide(total, unit) : null;

  return (
    <View className="mb-2 gap-2 px-1">
      <View className="flex-row flex-wrap gap-2">
        <Pill icon={<ArrowLeftRight color={colors.muted} size={14} />} label="Swap" onPress={() => router.push({ pathname: '/exercises/swap', params: { key: exercise.key } })} />
        {barbell && <Pill icon={<Disc3 color={showPlates ? colors.volt : colors.muted} size={14} />} label="Plates" active={showPlates} onPress={() => setShowPlates(!showPlates)} />}
        {ramp.length > 0 && <Pill icon={<Flame color={colors.muted} size={14} />} label="Warm-up" onPress={() => addWarmups(exercise.key, ramp)} />}
        {hasNext && (!superset || superset.last) && <Pill icon={<Link2 color={colors.muted} size={14} />} label="Superset" onPress={() => link(exercise.key)} />}
        {superset && <Pill icon={<Unlink color={colors.muted} size={14} />} label="Unlink" onPress={() => unlink(exercise.key)} />}
      </View>
      {showPlates && (
        <AppText variant="caption" className="px-1 text-fg" accessibilityLiveRegion="polite">
          {total === null
            ? 'Enter a weight to see the plates.'
            : load!.belowBar
              ? `${formatWeight(workKg, unit)} ${unit} is lighter than a ${load!.bar} ${unit} bar.`
              : load!.perSide.length === 0
                ? `Just the ${load!.bar} ${unit} bar.`
                : `${formatWeight(workKg, unit)} ${unit}: ${formatPlates(load!.perSide)} per side on a ${load!.bar} ${unit} bar${load!.remainder ? ` (${load!.remainder} ${unit} short with standard plates)` : ''}.`}
        </AppText>
      )}
    </View>
  );
}

export function ExerciseCard({
  exercise,
  index,
  total,
  previous,
  hint,
  unit,
  defaultRest,
  superset = null,
}: {
  exercise: WorkoutExercise;
  index: number;
  total: number;
  previous: LastSet[] | undefined;
  hint?: Hint | null;
  unit: Unit;
  defaultRest: number;
  superset?: SupersetInfo;
}) {
  const addSet = useWorkoutStore((s) => s.addSet);
  const moveExercise = useWorkoutStore((s) => s.moveExercise);
  const removeExercise = useWorkoutStore((s) => s.removeExercise);
  const rows = numberSets(exercise.sets, previous ?? []);
  const unitLabel = exercise.kind === 'weight_reps' ? unit : exercise.kind === 'duration' ? 'sec' : '';

  return (
    <View className={cn('rounded-2xl border bg-surface p-3', superset ? 'border-l-4 border-line border-l-volt' : 'border-line')}>
      {superset && (
        <AppText variant="caption" className="mb-1 pl-2 font-semibold uppercase tracking-wider text-volt">
          Superset {superset.label}{superset.last ? ' · rest after this one' : ' · go straight to the next'}
        </AppText>
      )}
      <View className="mb-2 flex-row items-center gap-1 pl-2">
        <AppText variant="heading" className="flex-1 text-volt" numberOfLines={1}>
          {exercise.name}
        </AppText>
        <IconButton label={`How to do ${exercise.name}`} onPress={() => router.push(`/exercise/${exercise.exerciseId}`)}>
          <Info color={colors.muted} size={18} />
        </IconButton>
        <IconButton label="Move up" onPress={() => moveExercise(exercise.key, -1)} className={index === 0 ? 'opacity-30' : ''}>
          <ChevronUp color={colors.muted} size={20} />
        </IconButton>
        <IconButton label="Move down" onPress={() => moveExercise(exercise.key, 1)} className={index === total - 1 ? 'opacity-30' : ''}>
          <ChevronDown color={colors.muted} size={20} />
        </IconButton>
        <IconButton label={`Remove ${exercise.name}`} onPress={() => removeExercise(exercise.key)}>
          <Trash2 color={colors.danger} size={18} />
        </IconButton>
      </View>

      {hint && <HintLine exercise={exercise} hint={hint} unit={unit} />}
      <ExerciseTools exercise={exercise} previous={previous} unit={unit} superset={superset} hasNext={index < total - 1} />

      <View className="mb-1 flex-row items-center gap-2 px-2">
        <AppText variant="caption" className="w-9 text-center">SET</AppText>
        <AppText variant="caption" className="w-20 text-center">PREVIOUS</AppText>
        {exercise.kind === 'weight_reps' && <AppText variant="caption" className="flex-1 text-center uppercase">{unitLabel}</AppText>}
        <AppText variant="caption" className="flex-1 text-center">{exercise.kind === 'duration' ? 'SEC' : 'REPS'}</AppText>
        <View className="w-11" />
      </View>

      {rows.map(({ set: s, index, workingIndex, previous: prev }) => (
        <SetRow
          key={s.key}
          exercise={exercise}
          set={s}
          index={index}
          workingIndex={workingIndex}
          previous={prev}
          unit={unit}
          restSeconds={exercise.restSeconds ?? defaultRest}
          restAfter={!superset || superset.last}
        />
      ))}

      <Pressable onPress={() => addSet(exercise.key)} className="mt-2 h-11 flex-row items-center justify-center gap-2 rounded-xl bg-raised active:bg-line">
        <Plus color={colors.fg} size={18} />
        <AppText variant="label" className="font-semibold text-fg">Add set</AppText>
      </Pressable>
    </View>
  );
}

/** Rest countdown pinned to the bottom of the workout screen. */
export function RestTimerBar() {
  const rest = useWorkoutStore((s) => s.rest);
  const adjust = useWorkoutStore((s) => s.adjustRest);
  const stop = useWorkoutStore((s) => s.stopRest);
  const now = useNow(250);
  const remaining = rest ? Math.ceil((rest.endsAt - now) / 1000) : 0;
  const notified = useRef<number | null>(null);

  useEffect(() => {
    if (rest && remaining <= 0 && notified.current !== rest.endsAt) {
      notified.current = rest.endsAt;
      haptic('success');
      stop();
    }
  }, [rest, remaining, stop]);

  if (!rest || remaining <= 0) return null;
  const progress = Math.min(1, Math.max(0, remaining / rest.totalSeconds));

  return (
    <View className="overflow-hidden rounded-2xl border border-line bg-raised">
      <View className="absolute bottom-0 left-0 top-0 bg-volt/15" style={{ width: `${progress * 100}%` }} />
      <View className="flex-row items-center gap-2 px-3 py-2">
        <Timer color={colors.volt} size={20} />
        <AppText variant="stat" className="flex-1 text-2xl" accessibilityLiveRegion="polite">
          {formatClock(remaining)}
        </AppText>
        <IconButton label="Subtract 15 seconds" onPress={() => adjust(-15)}>
          <Minus color={colors.fg} size={18} />
        </IconButton>
        <IconButton label="Add 15 seconds" onPress={() => adjust(15)}>
          <Plus color={colors.fg} size={18} />
        </IconButton>
        <IconButton label="Skip rest" onPress={stop}>
          <X color={colors.fg} size={18} />
        </IconButton>
      </View>
    </View>
  );
}
