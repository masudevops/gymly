import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/features/auth/auth-provider';
import type { Json } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

import type { SavePayload, UpdatePayload } from './model';
import type { PastSet } from './overload';
import { useWorkoutStore } from './store';

const PAGE = 20;

// Shared across hook instances (the root layout and the Profile "Sync now" row) so only one flush runs at a time.
let flushing = false;

async function saveOne(payload: SavePayload) {
  const { error } = await supabase.rpc('save_workout', { payload: payload as unknown as Json });
  if (error) throw error;
}

/**
 * Pushes finished workouts that haven't reached the server yet (offline, crash, closed tab).
 * Runs on mount, when the app returns to the foreground, and whenever a workout is finished.
 * Saving is idempotent on the workout id, so retries are safe.
 */
export function usePendingSaveSync() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const pending = useWorkoutStore((s) => s.pendingSaves);
  const markSaved = useWorkoutStore((s) => s.markSaved);

  const flush = useCallback(async () => {
    if (!session || flushing) return;
    const queue = useWorkoutStore.getState().pendingSaves;
    if (queue.length === 0) return;
    flushing = true;
    try {
      for (const p of queue) {
        try {
          await saveOne(p);
          markSaved(p.id);
        } catch {
          break; // probably offline; keep the rest queued for next time
        }
      }
      queryClient.invalidateQueries({ queryKey: ['workouts'] });
      queryClient.invalidateQueries({ queryKey: ['last-sets'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      queryClient.invalidateQueries({ queryKey: ['programs', 'active'] });
    } finally {
      flushing = false;
    }
  }, [session, markSaved, queryClient]);

  useEffect(() => {
    flush();
  }, [flush, pending.length]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && flush());
    return () => sub.remove();
  }, [flush]);

  return { pendingCount: pending.length, flush };
}

export type WorkoutSummary = {
  id: string;
  name: string;
  started_at: string;
  finished_at: string;
  workout_exercises: { id: string; exercise: { name: string } | null; workout_sets: { weight_kg: number | null; reps: number | null; is_warmup: boolean }[] }[];
};

export function useWorkoutHistory() {
  const { session } = useAuth();
  return useInfiniteQuery({
    queryKey: ['workouts', 'history', session?.user.id],
    enabled: !!session,
    initialPageParam: 0,
    getNextPageParam: (last: WorkoutSummary[], all) => (last.length === PAGE ? all.length * PAGE : undefined),
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from('workouts')
        .select('id, name, started_at, finished_at, workout_exercises(id, exercise:exercises(name), workout_sets(weight_kg, reps, is_warmup))')
        .order('started_at', { ascending: false })
        .order('position', { referencedTable: 'workout_exercises' })
        .range(pageParam, pageParam + PAGE - 1);
      if (error) throw error;
      return data as unknown as WorkoutSummary[];
    },
  });
}

export function useWorkoutDetail(id: string) {
  return useQuery({
    queryKey: ['workouts', 'detail', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workouts')
        .select(
          'id, name, notes, started_at, finished_at, workout_exercises(id, position, notes, exercise:exercises(id, name, kind, primary_muscle, secondary_muscles, primary_regions, secondary_regions), workout_sets(id, position, weight_kg, reps, duration_seconds, rpe, is_warmup))',
        )
        .eq('id', id)
        .order('position', { referencedTable: 'workout_exercises' })
        .order('position', { referencedTable: 'workout_exercises.workout_sets' })
        .single();
      if (error) throw error;
      return data;
    },
  });
}

export function useDeleteWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('workouts').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workouts'] });
      queryClient.invalidateQueries({ queryKey: ['last-sets'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export type LastSet = { set_position: number; weight_kg: number | null; reps: number | null; duration_seconds: number | null; is_warmup: boolean };

/** "Last time" numbers for each exercise in the active workout, keyed by exercise id. */
export function useLastSets(exerciseIds: string[]) {
  const ids = [...new Set(exerciseIds)].sort();
  return useQuery({
    queryKey: ['last-sets', ids],
    enabled: ids.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('last_sets_for_exercises', { exercise_ids: ids });
      if (error) throw error;
      const map: Record<string, LastSet[]> = {};
      for (const row of data) (map[row.exercise_id] ??= []).push(row);
      return map;
    },
  });
}

/**
 * Working sets from the last few sessions of each exercise, newest session first, keyed by exercise id.
 * Feeds the progression hints; only enabled for program sessions with hints switched on.
 */
export function useRecentSessions(exerciseIds: string[], enabled: boolean) {
  const ids = [...new Set(exerciseIds)].sort();
  return useQuery({
    queryKey: ['last-sets', 'recent', ids],
    enabled: enabled && ids.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('recent_sets_for_exercises', { exercise_ids: ids, sessions: 3 });
      if (error) throw error;
      const map: Record<string, PastSet[][]> = {};
      for (const row of data) {
        if (row.is_warmup) continue;
        const sessions = (map[row.exercise_id] ??= []);
        (sessions[row.session_index] ??= []).push({ weightKg: row.weight_kg === null ? null : Number(row.weight_kg), reps: row.reps });
      }
      // A session made only of warm-ups leaves a hole; drop it so index 0 is the latest real session.
      for (const id of Object.keys(map)) map[id] = map[id].filter(Boolean);
      return map;
    },
  });
}

export function useUpdateWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: UpdatePayload) => {
      const { error } = await supabase.rpc('update_workout', { payload: payload as unknown as Json });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workouts'] });
      queryClient.invalidateQueries({ queryKey: ['last-sets'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}
