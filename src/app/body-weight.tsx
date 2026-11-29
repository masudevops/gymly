import { Pencil, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { LineChart } from '@/components/charts';
import { Chip, ErrorNote, Field, Header, IconButton, Loading } from '@/components/form';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { useUnit } from '@/features/profile/api';
import { useBodyMeasurements, useDeleteMeasurement, useSaveMeasurement } from '@/features/progress/api';
import { confirm } from '@/lib/confirm';
import { addDays, fromDay, shortDate, toDay } from '@/lib/dates';
import { displayToKg } from '@/lib/fitness';
import { formatWeight, parseNumber } from '@/lib/format';
import { colors } from '@/theme/tokens';

const CM_PER_IN = 2.54;
const waistUnit = (unit: 'kg' | 'lb') => (unit === 'kg' ? 'cm' : 'in');
const waistText = (cm: number, unit: 'kg' | 'lb') => {
  const v = unit === 'kg' ? cm : cm / CM_PER_IN;
  return String(Math.round(v * 10) / 10);
};

/** Log and correct body measurements: weight and an optional waist, one entry per day. */
export default function BodyWeightScreen() {
  const unit = useUnit();
  const body = useBodyMeasurements();
  const save = useSaveMeasurement();
  const remove = useDeleteMeasurement();
  const [today] = useState(() => toDay(new Date()));
  const yesterday = toDay(addDays(fromDay(today), -1));
  const [day, setDay] = useState(today);
  const [weight, setWeight] = useState<string | null>(null); // null = not edited: show the day's saved value
  const [waist, setWaist] = useState<string | null>(null);

  const entries = body.data ?? [];
  const existing = entries.find((m) => m.measured_on === day);
  const weightText = weight ?? (existing?.weight_kg != null ? formatWeight(Number(existing.weight_kg), unit) : '');
  const waistInput = waist ?? (existing?.waist_cm != null ? waistText(Number(existing.waist_cm), unit) : '');

  const w = weightText.trim() === '' ? null : parseNumber(weightText);
  const wKg = w === null ? null : displayToKg(w, unit);
  const ws = waistInput.trim() === '' ? null : parseNumber(waistInput);
  const wsCm = ws === null ? null : unit === 'kg' ? ws : ws * CM_PER_IN;
  const weightError = weightText.trim() !== '' && (wKg === null || wKg < 20 || wKg > 400) ? `Enter a weight between ${unit === 'kg' ? '20 and 400 kg' : '44 and 880 lb'}.` : undefined;
  const waistError = waistInput.trim() !== '' && (wsCm === null || wsCm < 40 || wsCm > 250) ? `Enter a waist between ${unit === 'kg' ? '40 and 250 cm' : '16 and 98 in'}.` : undefined;
  const canSave = !weightError && !waistError && (wKg !== null || wsCm !== null || !!existing);

  const pick = (d: string) => {
    setDay(d);
    setWeight(null);
    setWaist(null);
  };
  const onSave = () => {
    if (!canSave) return;
    save.mutate({ day, weightKg: wKg, waistCm: wsCm }, { onSuccess: () => pick(today) });
  };

  const weights = entries.filter((m) => m.weight_kg !== null);
  const waists = entries.filter((m) => m.waist_cm !== null);

  return (
    <Screen>
      <Header title="Body measurements" />
      <Card className="gap-4">
        <View className="flex-row flex-wrap items-center gap-2">
          <AppText variant="heading" className="mr-1">{existing ? 'Edit' : 'Log'}</AppText>
          <Chip label="Today" selected={day === today} onPress={() => pick(today)} />
          <Chip label="Yesterday" selected={day === yesterday} onPress={() => pick(yesterday)} />
          {day !== today && day !== yesterday && <Chip label={shortDate(day)} selected />}
        </View>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label={`Weight (${unit})`} value={weightText} onChangeText={setWeight} placeholder={unit === 'kg' ? 'e.g. 80.5' : 'e.g. 177'} keyboardType="decimal-pad" inputMode="decimal" maxLength={6} error={weightError} />
          </View>
          <View className="flex-1">
            <Field label={`Waist (${waistUnit(unit)}, optional)`} value={waistInput} onChangeText={setWaist} placeholder={unit === 'kg' ? 'e.g. 84' : 'e.g. 33'} keyboardType="decimal-pad" inputMode="decimal" maxLength={5} error={waistError} />
          </View>
        </View>
        <AppText variant="caption">Weigh in at a similar time of day, ideally in the morning. Measure your waist at the navel, relaxed.</AppText>
        {save.error && <ErrorNote message="Couldn't save. Try again." />}
        <Button title={save.isPending ? 'Saving…' : existing && wKg === null && wsCm === null ? 'Remove entry' : 'Save'} onPress={onSave} disabled={!canSave || save.isPending} />
      </Card>

      {body.isPending ? (
        <Loading />
      ) : (
        <>
          {weights.length > 1 && (
            <Card className="mt-4 gap-2">
              <AppText variant="label">Weight ({unit})</AppText>
              <LineChart
                color={colors.iris}
                accessibilityLabel="Body weight trend"
                format={(v) => formatWeight(v, unit)}
                data={weights.map((m) => ({ x: fromDay(m.measured_on).getTime(), y: Number(m.weight_kg) }))}
              />
            </Card>
          )}
          {waists.length > 1 && (
            <Card className="mt-4 gap-2">
              <AppText variant="label">Waist ({waistUnit(unit)})</AppText>
              <LineChart
                color={colors.volt}
                accessibilityLabel="Waist trend"
                format={(v) => waistText(v, unit)}
                data={waists.map((m) => ({ x: fromDay(m.measured_on).getTime(), y: Number(m.waist_cm) }))}
              />
            </Card>
          )}
          <View className="mt-4 gap-2">
            {[...entries].reverse().map((m) => (
              <View key={m.id} className="flex-row items-center rounded-xl border border-line bg-surface py-1 pl-4 pr-1">
                <Pressable accessibilityRole="button" accessibilityLabel={`Edit entry for ${shortDate(m.measured_on)}`} onPress={() => pick(m.measured_on)} className="flex-1 flex-row items-center gap-3 py-2">
                  <AppText variant="label" className="flex-1">{shortDate(m.measured_on)}</AppText>
                  {m.waist_cm !== null && <AppText variant="label">waist {waistText(Number(m.waist_cm), unit)} {waistUnit(unit)}</AppText>}
                  {m.weight_kg !== null && <AppText variant="body" className="font-semibold">{formatWeight(Number(m.weight_kg), unit)} {unit}</AppText>}
                  <Pencil color={colors.faint} size={14} />
                </Pressable>
                <IconButton
                  label={`Delete entry for ${shortDate(m.measured_on)}`}
                  onPress={async () => (await confirm('Delete entry?', `Remove the ${shortDate(m.measured_on)} entry?`, 'Delete', true)) && remove.mutate(m.id)}
                >
                  <Trash2 color={colors.faint} size={16} />
                </IconButton>
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}
