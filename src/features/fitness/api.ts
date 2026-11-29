import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import { useProfile } from '@/features/profile/api';
import { useBodyMeasurements } from '@/features/progress/api';
import type { TablesUpdate } from '@/lib/database.types';
import { toDay } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

import { fitnessSummary } from './model';

/** Latest logged body weight in kg (body_measurements is the single source of current weight). */
export function useLatestWeight() {
  const body = useBodyMeasurements();
  const withWeight = (body.data ?? []).filter((m) => m.weight_kg !== null);
  const last = withWeight[withWeight.length - 1];
  const waists = (body.data ?? []).filter((m) => m.waist_cm !== null);
  const lastWaist = waists[waists.length - 1];
  return { kg: last ? Number(last.weight_kg) : null, waistCm: lastWaist ? Number(lastWaist.waist_cm) : null, isPending: body.isPending };
}

export type BodyProfileSave = {
  profile: TablesUpdate<'profiles'>;
  /** Logged as today's weigh-in when set (replaces an entry already logged today). */
  weightKg: number | null;
};

/** Saves the body profile: today's weigh-in first (if any), then the profile fields. */
export function useSaveBodyProfile() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ profile, weightKg }: BodyProfileSave) => {
      if (weightKg !== null) {
        const { error } = await supabase
          .from('body_measurements')
          .upsert({ measured_on: toDay(new Date()), weight_kg: Math.round(weightKg * 100) / 100 }, { onConflict: 'user_id,measured_on' });
        if (error) throw error;
      }
      const { data, error } = await supabase.from('profiles').update(profile).eq('id', session!.user.id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['profile', data.id], data);
      queryClient.invalidateQueries({ queryKey: ['stats', 'body'] });
    },
  });
}

/** Profile + latest weigh-in, summarised for the dashboard and the Profile card. */
export function useFitness() {
  const profile = useProfile();
  const latest = useLatestWeight();
  const p = profile.data;
  return { profile: p, summary: p ? fitnessSummary(p, latest.kg, new Date(), latest.waistCm) : null, isPending: profile.isPending || latest.isPending, error: profile.error };
}
