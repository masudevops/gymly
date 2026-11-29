// Pure, framework-free model of an in-progress workout. All weights in kg.
// The zustand store (store.ts) wraps these functions; tests cover them directly.
import type { Progression } from './overload';

export type ExerciseKind = 'weight_reps' | 'reps_only' | 'duration';

export type SetEntry = {
  key: string;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  rpe: number | null;
  isWarmup: boolean;
  done: boolean;
};

export type WorkoutExercise = {
  key: string;
  exerciseId: string;
  name: string;
  kind: ExerciseKind;
  notes: string;
  restSeconds: number | null; // per-exercise override from a template
  /** Rep range and equipment from a program day; drives progression hints. Absent outside program sessions. */
  progression?: Progression | null;
  /** Equipment (for plate math and swap filtering) and named program alternatives, when known. */
  equipment?: string | null;
  alternatives?: string[];
  /** Consecutive exercises sharing an id form a superset (rest only after the last one each round). */
  supersetId?: string | null;
  sets: SetEntry[];
};

/** Set when the workout is a session of the user's active program. */
export type ProgramContext = { enrollmentId: string; programDayId: string; label: string };

export type ActiveWorkout = {
  id: string; // client-generated; becomes workouts.id (idempotent save)
  name: string;
  notes: string;
  templateId: string | null;
  program?: ProgramContext | null;
  startedAt: string; // ISO
  exercises: WorkoutExercise[];
};

export type ExerciseRef = { id: string; name: string; kind: ExerciseKind; equipment?: string };

export type TemplateSeed = {
  id: string | null; // null for program sessions (not a saved template)
  name: string;
  program?: ProgramContext;
  exercises: { exercise: ExerciseRef; targetSets: number; targetRepsMin: number | null; restSeconds: number | null; progression?: Progression | null; alternatives?: string[]; supersetWithNext?: boolean }[];
};

export const newKey = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** RFC 4122 v4 UUID (crypto.randomUUID where available). */
export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function emptySet(prev?: SetEntry): SetEntry {
  return {
    key: newKey(),
    weightKg: prev?.weightKg ?? null,
    reps: prev?.reps ?? null,
    durationSeconds: prev?.durationSeconds ?? null,
    rpe: null,
    isWarmup: false,
    done: false,
  };
}

function defaultName(date: Date): string {
  const h = date.getHours();
  const part = h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
  return `${part} Workout`;
}

/** Superset ids for seeded exercises: an exercise flagged supersetWithNext shares its id with the next one. */
function seedSupersets(list: TemplateSeed['exercises']): (string | null)[] {
  const ids: (string | null)[] = [];
  list.forEach((t, i) => {
    const prev = list[i - 1];
    if (prev?.supersetWithNext) ids.push(ids[i - 1]);
    else ids.push(t.supersetWithNext && i < list.length - 1 ? newKey() : null);
  });
  return ids;
}

export function startWorkout(now = new Date(), template?: TemplateSeed): ActiveWorkout {
  const supersets = seedSupersets(template?.exercises ?? []);
  return {
    id: uuid(),
    name: template?.name ?? defaultName(now),
    notes: '',
    templateId: template?.id ?? null,
    program: template?.program ?? null,
    startedAt: now.toISOString(),
    exercises: (template?.exercises ?? []).map((t, i) => ({
      key: newKey(),
      exerciseId: t.exercise.id,
      name: t.exercise.name,
      kind: t.exercise.kind,
      notes: '',
      restSeconds: t.restSeconds,
      progression: t.progression ?? null,
      equipment: t.exercise.equipment ?? null,
      alternatives: t.alternatives ?? [],
      supersetId: supersets[i],
      // Targets pre-fill reps (or seconds for timed exercises); weights come from "last time" hints.
      sets: Array.from({ length: Math.max(1, t.targetSets) }, () =>
        t.exercise.kind === 'duration' ? { ...emptySet(), durationSeconds: t.targetRepsMin } : { ...emptySet(), reps: t.targetRepsMin },
      ),
    })),
  };
}

export function addExercises(w: ActiveWorkout, refs: ExerciseRef[]): ActiveWorkout {
  const added = refs.map<WorkoutExercise>((r) => ({
    key: newKey(),
    exerciseId: r.id,
    name: r.name,
    kind: r.kind,
    notes: '',
    restSeconds: null,
    equipment: r.equipment ?? null,
    sets: [emptySet()],
  }));
  return { ...w, exercises: [...w.exercises, ...added] };
}

const mapExercise = (w: ActiveWorkout, exKey: string, fn: (e: WorkoutExercise) => WorkoutExercise): ActiveWorkout => ({
  ...w,
  exercises: w.exercises.map((e) => (e.key === exKey ? fn(e) : e)),
});

export function removeExercise(w: ActiveWorkout, exKey: string): ActiveWorkout {
  return { ...w, exercises: w.exercises.filter((e) => e.key !== exKey) };
}

export function moveExercise(w: ActiveWorkout, exKey: string, dir: -1 | 1): ActiveWorkout {
  const i = w.exercises.findIndex((e) => e.key === exKey);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= w.exercises.length) return w;
  const next = [...w.exercises];
  [next[i], next[j]] = [next[j], next[i]];
  return { ...w, exercises: next };
}

/** Adds a set pre-filled from the previous one (most people repeat the same weight). */
export function addSet(w: ActiveWorkout, exKey: string): ActiveWorkout {
  return mapExercise(w, exKey, (e) => ({ ...e, sets: [...e.sets, emptySet(e.sets[e.sets.length - 1])] }));
}

export function updateSet(w: ActiveWorkout, exKey: string, setKey: string, patch: Partial<Omit<SetEntry, 'key'>>): ActiveWorkout {
  return mapExercise(w, exKey, (e) => ({ ...e, sets: e.sets.map((s) => (s.key === setKey ? { ...s, ...patch } : s)) }));
}

/**
 * Replaces an exercise (machine taken, no equipment). Untouched exercise: swapped in place, keeping set
 * count and reps but clearing weights. With sets already done: those stay with the original and the
 * remaining sets move to the replacement, inserted right after it.
 */
export function swapExercise(w: ActiveWorkout, exKey: string, ref: ExerciseRef): ActiveWorkout {
  const i = w.exercises.findIndex((e) => e.key === exKey);
  if (i < 0) return w;
  const e = w.exercises[i];
  const fresh = (sets: SetEntry[]) => sets.map((s) => ({ ...s, key: newKey(), weightKg: null, done: false }));
  const progression = e.progression && ref.equipment ? { ...e.progression, equipment: ref.equipment as Progression['equipment'] } : e.progression;
  const replacement: WorkoutExercise = { ...e, key: newKey(), exerciseId: ref.id, name: ref.name, kind: ref.kind, equipment: ref.equipment ?? null, progression, alternatives: [] };
  const done = e.sets.filter((s) => s.done);
  const next = [...w.exercises];
  if (done.length === 0) {
    next[i] = { ...replacement, sets: fresh(e.sets) };
  } else {
    const remaining = e.sets.filter((s) => !s.done);
    next[i] = { ...e, sets: done };
    next.splice(i + 1, 0, { ...replacement, sets: remaining.length ? fresh(remaining) : [emptySet()] });
  }
  return { ...w, exercises: next };
}

/** Groups an exercise with the one after it (joining any superset either already belongs to). */
export function linkWithNext(w: ActiveWorkout, exKey: string): ActiveWorkout {
  const i = w.exercises.findIndex((e) => e.key === exKey);
  const a = w.exercises[i];
  const b = w.exercises[i + 1];
  if (!a || !b) return w;
  const id = a.supersetId ?? b.supersetId ?? newKey();
  const merge = new Set([a.supersetId, b.supersetId].filter(Boolean));
  return { ...w, exercises: w.exercises.map((e, k) => (k === i || k === i + 1 || (e.supersetId && merge.has(e.supersetId)) ? { ...e, supersetId: id } : e)) };
}

/** Takes an exercise out of its superset; a group left with one exercise dissolves. */
export function unlinkSuperset(w: ActiveWorkout, exKey: string): ActiveWorkout {
  const e = w.exercises.find((x) => x.key === exKey);
  if (!e?.supersetId) return w;
  const id = e.supersetId;
  const next = w.exercises.map((x) => (x.key === exKey ? { ...x, supersetId: null } : x));
  const left = next.filter((x) => x.supersetId === id);
  return { ...w, exercises: left.length < 2 ? next.map((x) => (x.supersetId === id ? { ...x, supersetId: null } : x)) : next };
}

export type SupersetInfo = { label: string; first: boolean; last: boolean } | null;

/** Superset label (A, B, …) and position for each exercise, from consecutive runs of the same id. */
export function supersetLayout(exercises: WorkoutExercise[]): SupersetInfo[] {
  const out: SupersetInfo[] = [];
  let letter = 0;
  exercises.forEach((e, i) => {
    const prev = exercises[i - 1];
    const next = exercises[i + 1];
    const inPrev = !!e.supersetId && prev?.supersetId === e.supersetId;
    const inNext = !!e.supersetId && next?.supersetId === e.supersetId;
    if (!inPrev && !inNext) return out.push(null);
    if (!inPrev) letter += 1;
    out.push({ label: String.fromCharCode(64 + letter), first: !inPrev, last: !inNext });
  });
  return out;
}

/** Inserts warm-up sets before the working sets. */
export function addWarmups(w: ActiveWorkout, exKey: string, warmups: { weightKg: number; reps: number }[]): ActiveWorkout {
  return mapExercise(w, exKey, (e) => ({
    ...e,
    sets: [...warmups.map((x) => ({ ...emptySet(), weightKg: x.weightKg, reps: x.reps, isWarmup: true })), ...e.sets],
  }));
}

/** Applies a progression hint: fills weight and reps into working sets that aren't ticked yet. */
export function applySuggestion(w: ActiveWorkout, exKey: string, values: { weightKg: number | null; reps: number }): ActiveWorkout {
  return mapExercise(w, exKey, (e) => ({
    ...e,
    sets: e.sets.map((s) =>
      s.done || s.isWarmup ? s : { ...s, reps: values.reps, weightKg: e.kind === 'weight_reps' && values.weightKg !== null ? values.weightKg : s.weightKg },
    ),
  }));
}

export function removeSet(w: ActiveWorkout, exKey: string, setKey: string): ActiveWorkout {
  return mapExercise(w, exKey, (e) => ({ ...e, sets: e.sets.filter((s) => s.key !== setKey) }));
}

/** A set is loggable once it has the values its exercise kind needs. */
export function isSetComplete(kind: ExerciseKind, s: SetEntry): boolean {
  if (kind === 'duration') return (s.durationSeconds ?? 0) > 0;
  if (kind === 'reps_only') return (s.reps ?? 0) > 0;
  return (s.reps ?? 0) > 0 && s.weightKg !== null && s.weightKg >= 0;
}

export function workoutStats(w: ActiveWorkout) {
  let sets = 0;
  let volumeKg = 0;
  for (const e of w.exercises) {
    for (const s of e.sets) {
      if (!s.done) continue;
      sets += 1;
      if (!s.isWarmup && e.kind === 'weight_reps') volumeKg += (s.weightKg ?? 0) * (s.reps ?? 0);
    }
  }
  return { exercises: w.exercises.length, sets, volumeKg };
}

/** Payload for the save_workout RPC: only completed sets; exercises without any are dropped. */
export function toSavePayload(w: ActiveWorkout, finishedAt = new Date()) {
  const exercises = w.exercises
    .map((e) => ({
      exercise_id: e.exerciseId,
      notes: e.notes || null,
      sets: e.sets
        .filter((s) => s.done && isSetComplete(e.kind, s))
        .map((s) => ({
          weight_kg: e.kind === 'weight_reps' ? s.weightKg : null,
          reps: e.kind === 'duration' ? null : s.reps,
          duration_seconds: e.kind === 'duration' ? s.durationSeconds : null,
          rpe: s.rpe,
          is_warmup: s.isWarmup,
        })),
    }))
    .filter((e) => e.sets.length > 0);

  return {
    id: w.id,
    name: w.name.trim() || 'Workout',
    notes: w.notes.trim() || null,
    template_id: w.templateId,
    enrollment_id: w.program?.enrollmentId ?? null,
    program_day_id: w.program?.programDayId ?? null,
    started_at: w.startedAt,
    finished_at: finishedAt.toISOString(),
    exercises,
  };
}

export type SavePayload = ReturnType<typeof toSavePayload>;

/** A saved workout as loaded for editing (shape of useWorkoutDetail). */
export type SavedWorkout = {
  id: string;
  name: string;
  notes: string | null;
  started_at: string;
  workout_exercises: {
    notes: string | null;
    exercise: { id: string; name: string; kind: ExerciseKind } | null;
    workout_sets: { weight_kg: number | null; reps: number | null; duration_seconds: number | null; rpe: number | null; is_warmup: boolean }[];
  }[];
};

/** Turns a saved workout into the editable model. Every saved set counts as done. */
export function fromSavedWorkout(w: SavedWorkout): ActiveWorkout {
  return {
    id: w.id,
    name: w.name,
    notes: w.notes ?? '',
    templateId: null,
    program: null,
    startedAt: w.started_at,
    exercises: w.workout_exercises
      .filter((we) => we.exercise)
      .map((we) => ({
        key: newKey(),
        exerciseId: we.exercise!.id,
        name: we.exercise!.name,
        kind: we.exercise!.kind,
        notes: we.notes ?? '',
        restSeconds: null,
        sets: we.workout_sets.map((s) => ({
          key: newKey(),
          weightKg: s.weight_kg === null ? null : Number(s.weight_kg),
          reps: s.reps,
          durationSeconds: s.duration_seconds,
          rpe: s.rpe === null ? null : Number(s.rpe),
          isWarmup: s.is_warmup,
          done: true,
        })),
      })),
  };
}

/** Payload for update_workout: like a save, but every complete set is kept (no "done" ticks when editing). */
export function toUpdatePayload(w: ActiveWorkout) {
  const all = { ...w, exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: true })) })) };
  const { id, name, notes, exercises } = toSavePayload(all);
  return { id, name, notes, exercises };
}

export type UpdatePayload = ReturnType<typeof toUpdatePayload>;
