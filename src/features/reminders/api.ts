import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import type { TablesUpdate } from '@/lib/database.types';
import { userTimeZone } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

import { subscribeToPush, unsubscribeFromPush } from './push';

type Schedule = { days: number[]; time: string };

/** Turns reminders on: subscribes this device, stores the subscription and schedule, makes sure the sender is scheduled. */
export function useEnableReminders() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ days, time }: Schedule) => {
      const sub = await subscribeToPush();
      const { error: subError } = await supabase.from('push_subscriptions').upsert({ endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth }, { onConflict: 'endpoint' });
      if (subError) throw subError;
      const patch: TablesUpdate<'profiles'> = { reminders_enabled: true, reminder_days: days, reminder_time: time, time_zone: userTimeZone() };
      const { data, error } = await supabase.from('profiles').update(patch).eq('id', session!.user.id).select().single();
      if (error) throw error;
      // Registers the 10-minute sender with the function's own URL; harmless if it already exists.
      await supabase.functions.invoke('send-reminders', { body: { action: 'ensure' } }).catch(() => {});
      return data;
    },
    onSuccess: (data) => queryClient.setQueryData(['profile', data.id], data),
  });
}

/** Saves a new schedule without re-prompting (reminders already on). */
export function useUpdateReminderSchedule() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ days, time }: Schedule) => {
      const { data, error } = await supabase
        .from('profiles')
        .update({ reminder_days: days, reminder_time: time, time_zone: userTimeZone() })
        .eq('id', session!.user.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => queryClient.setQueryData(['profile', data.id], data),
  });
}

/** Turns reminders off and removes this device's subscription. */
export function useDisableReminders() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const endpoint = await unsubscribeFromPush().catch(() => null);
      if (endpoint) await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
      const { data, error } = await supabase.from('profiles').update({ reminders_enabled: false }).eq('id', session!.user.id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => queryClient.setQueryData(['profile', data.id], data),
  });
}
