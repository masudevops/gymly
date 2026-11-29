// Shared body-profile inputs for onboarding and the Body profile screen.
import { View } from 'react-native';

import { ChoiceCard, Field, Segmented } from '@/components/form';
import { AppText } from '@/components/ui';
import { ACTIVITY_LEVELS, type Sex } from '@/lib/body';
import type { Unit } from '@/lib/fitness';

import type { BodyDraft } from './draft';

export type BodyErrors = Partial<Record<'age' | 'heightCm' | 'weightKg', string>>;

const SEX_OPTIONS: { value: Sex; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'unspecified', label: 'Prefer not to say' },
];

export function BodyFields({ draft, onChange, unit, errors }: { draft: BodyDraft; onChange: (d: BodyDraft) => void; unit: Unit; errors: BodyErrors }) {
  const set = (patch: Partial<BodyDraft>) => onChange({ ...draft, ...patch });
  return (
    <View className="gap-5">
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Field label="Age" value={draft.age} onChangeText={(age) => set({ age })} placeholder="e.g. 30" keyboardType="number-pad" inputMode="numeric" maxLength={3} error={errors.age} />
        </View>
        <View className="flex-1">
          <Field
            label={`Current weight (${unit})`}
            value={draft.weight}
            onChangeText={(weight) => set({ weight })}
            placeholder={unit === 'kg' ? 'e.g. 80' : 'e.g. 176'}
            keyboardType="decimal-pad"
            inputMode="decimal"
            maxLength={6}
            error={errors.weightKg}
          />
        </View>
      </View>

      {unit === 'kg' ? (
        <Field label="Height (cm)" value={draft.heightCm} onChangeText={(heightCm) => set({ heightCm })} placeholder="e.g. 178" keyboardType="decimal-pad" inputMode="decimal" maxLength={5} error={errors.heightCm} />
      ) : (
        <View className="gap-1.5">
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Field label="Height (ft)" value={draft.heightFt} onChangeText={(heightFt) => set({ heightFt })} placeholder="5" keyboardType="number-pad" inputMode="numeric" maxLength={1} />
            </View>
            <View className="flex-1">
              <Field label="(in)" value={draft.heightIn} onChangeText={(heightIn) => set({ heightIn })} placeholder="10" keyboardType="number-pad" inputMode="numeric" maxLength={2} />
            </View>
          </View>
          {errors.heightCm && <AppText variant="caption" className="text-danger">{errors.heightCm}</AppText>}
        </View>
      )}

      <View className="gap-1.5">
        <AppText variant="label">Sex (for calorie estimates)</AppText>
        <View className="self-start">
          <Segmented<Sex | ''> label="Sex" value={draft.sex ?? ''} onChange={(sex) => set({ sex: sex || null })} options={SEX_OPTIONS} />
        </View>
      </View>

      <View className="gap-2">
        <AppText variant="label">Activity outside workouts</AppText>
        {ACTIVITY_LEVELS.map((a) => (
          <ChoiceCard key={a.value} compact title={a.title} body={a.body} selected={draft.activity === a.value} onPress={() => set({ activity: a.value })} />
        ))}
      </View>
    </View>
  );
}
