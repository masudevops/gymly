import { BellOff, BellRing, Share } from 'lucide-react-native';
import { useState } from 'react';
import { Switch, View } from 'react-native';

import { Chip, ErrorNote, Header, Loading, Stepper } from '@/components/form';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { useProfile } from '@/features/profile/api';
import { useDisableReminders, useEnableReminders, useUpdateReminderSchedule } from '@/features/reminders/api';
import { defaultDays, formatTime, fromMinutes, MAX_TIME, MIN_TIME, scheduleLabel, toMinutes, WEEKDAYS } from '@/features/reminders/model';
import { pushSupport } from '@/features/reminders/push';
import { colors } from '@/theme/tokens';

/** Workout reminders: a push notification on chosen days at a chosen time, skipped if you've already trained. */
export default function RemindersScreen() {
  const profile = useProfile();
  if (profile.isPending) return <Screen><Header title="Workout reminders" /><Loading /></Screen>;
  if (!profile.data) return <Screen><Header title="Workout reminders" /><ErrorNote message="Couldn’t load your profile." /></Screen>;
  return <Editor p={profile.data} />;
}

function Editor({ p }: { p: NonNullable<ReturnType<typeof useProfile>['data']> }) {
  const [support] = useState(pushSupport);
  const enable = useEnableReminders();
  const disable = useDisableReminders();
  const update = useUpdateReminderSchedule();
  const [days, setDays] = useState<number[]>(p.reminder_days.length ? p.reminder_days : defaultDays(p.training_days));
  const [mins, setMins] = useState(toMinutes(p.reminder_time));
  const time = fromMinutes(mins);
  const on = p.reminders_enabled;
  const busy = enable.isPending || disable.isPending || update.isPending;
  const changed = on && (days.slice().sort().join() !== [...p.reminder_days].sort().join() || time !== p.reminder_time.slice(0, 5));
  const toggleDay = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));

  const error = enable.error as Error | null;
  const errorText = error?.message === 'permission'
    ? 'Notifications are blocked for Gymly. Allow them in your browser or phone settings, then try again.'
    : error
      ? 'Couldn’t turn on reminders on this device. Try again.'
      : disable.error || update.error
        ? 'Couldn’t save. Try again.'
        : null;

  return (
    <Screen>
      <Header title="Workout reminders" />
      <AppText variant="label" className="mb-5">
        A gentle nudge on your training days. If you’ve already logged a workout that day, Gymly stays quiet.
      </AppText>

      {support === 'ios-install' && (
        <Card className="mb-4 gap-2 border-volt/40">
          <View className="flex-row items-center gap-2">
            <Share color={colors.volt} size={18} />
            <AppText variant="heading">Add Gymly to your Home Screen</AppText>
          </View>
          <AppText variant="label">On iPhone and iPad, reminders work once Gymly is installed: tap Share in Safari, then Add to Home Screen, and open Gymly from there.</AppText>
        </Card>
      )}
      {support === 'unsupported' && (
        <Card className="mb-4"><AppText variant="label">This browser doesn’t support notifications. Try Chrome, Edge, Firefox or Safari, or Gymly on your phone’s Home Screen.</AppText></Card>
      )}

      <Card className="gap-5">
        <View className="flex-row items-center gap-3">
          {on ? <BellRing color={colors.volt} size={22} /> : <BellOff color={colors.muted} size={22} />}
          <View className="flex-1">
            <AppText variant="body" className="font-medium">Reminders</AppText>
            <AppText variant="caption">{on ? scheduleLabel(p.reminder_days, p.reminder_time) : 'Off'}</AppText>
          </View>
          <Switch
            accessibilityLabel="Workout reminders"
            value={on}
            disabled={busy || (support !== 'supported' && !on) || (!on && days.length === 0)}
            onValueChange={(v) => (v ? enable.mutate({ days, time }) : disable.mutate())}
            trackColor={{ false: colors.line, true: colors.volt }}
            thumbColor={colors.fg}
            // react-native-web only: otherwise the "on" thumb is its default teal. Native ignores it.
            {...({ activeThumbColor: colors.fg } as object)}
          />
        </View>

        <View className="gap-2">
          <AppText variant="label">Days</AppText>
          <View className="flex-row flex-wrap gap-2">
            {WEEKDAYS.map((w) => <Chip key={w.day} label={w.short} selected={days.includes(w.day)} onPress={() => toggleDay(w.day)} />)}
          </View>
        </View>

        <View className="flex-row items-center justify-between gap-3">
          <AppText variant="label">Time</AppText>
          <Stepper
            value={formatTime(time)}
            decrementLabel="Earlier"
            incrementLabel="Later"
            canDecrement={mins > MIN_TIME}
            canIncrement={mins < MAX_TIME}
            onDecrement={() => setMins(Math.max(MIN_TIME, mins - 30))}
            onIncrement={() => setMins(Math.min(MAX_TIME, mins + 30))}
          />
        </View>

        {errorText && <ErrorNote message={errorText} />}
        {changed && <Button title={update.isPending ? 'Saving…' : 'Save schedule'} disabled={busy || days.length === 0} onPress={() => update.mutate({ days, time })} />}
        {!on && days.length === 0 && <AppText variant="caption">Pick at least one day.</AppText>}
      </Card>

      <AppText variant="caption" className="mt-4 text-muted">
        Reminders use your device’s current time zone and arrive within about 10 minutes of the time you pick. Each device you turn them on for gets its own reminder.
      </AppText>
    </Screen>
  );
}
