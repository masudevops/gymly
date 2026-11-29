import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ChoiceCard, Chip, ErrorNote, Field, Header, Loading, Segmented } from '@/components/form';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { useLatestWeight, useSaveBodyProfile } from '@/features/fitness/api';
import { BodyFields } from '@/features/fitness/body-fields';
import { draftFrom, parseDraft, type BodyDraft } from '@/features/fitness/draft';
import { GOAL_OPTIONS } from '@/features/fitness/model';
import { useProfile } from '@/features/profile/api';
import { birthYearFor, validateBody, WEIGHT_GOALS, type FitnessGoal } from '@/lib/body';
import { recommendTarget } from '@/lib/target';
import { toDay } from '@/lib/dates';
import { displayToKg } from '@/lib/fitness';
import { formatWeight, parseNumber } from '@/lib/format';

type Experience = 'beginner' | 'intermediate' | 'advanced';
type Access = 'full_gym' | 'dumbbells' | 'bodyweight';
const SESSION_OPTIONS = ['30', '45', '60', '75', '90'] as const;

/** Edit My Fitness Goals: goal, target weight, experience, training setup and body details. All optional. */
export default function BodyProfileScreen() {
  const profile = useProfile();
  const latest = useLatestWeight();
  if (profile.isPending || latest.isPending) return <Screen><Header title="Edit My Fitness Goals" /><Loading /></Screen>;
  if (!profile.data) return <Screen><Header title="Edit My Fitness Goals" /><ErrorNote message="Couldn’t load your profile." /></Screen>;
  return <Editor p={profile.data} latestKg={latest.kg} waistCm={latest.waistCm} />;
}

function Editor({ p, latestKg, waistCm }: { p: NonNullable<ReturnType<typeof useProfile>['data']>; latestKg: number | null; waistCm: number | null }) {
  const unit = p.unit;
  const save = useSaveBodyProfile();
  const [goal, setGoal] = useState<FitnessGoal | null>(p.goal);
  const [experience, setExperience] = useState<Experience | null>(p.experience);
  const [access, setAccess] = useState<Access | null>(p.equipment_access);
  const [minutes, setMinutes] = useState<string>(p.session_minutes ? String(p.session_minutes) : '');
  const [target, setTarget] = useState(p.target_weight_kg === null ? '' : formatWeight(Number(p.target_weight_kg), unit));
  const [body, setBody] = useState<BodyDraft>(() => draftFrom(p, latestKg, unit));
  const [showErrors, setShowErrors] = useState(false);

  const parsed = parseDraft(body, unit);
  const targetNum = target.trim() === '' ? null : (parseNumber(target) ?? NaN);
  const targetKg = targetNum === null || Number.isNaN(targetNum) ? targetNum : displayToKg(targetNum, unit);
  const errors = validateBody({ ...parsed, targetKg });
  const currentKg = parsed.weightKg !== null && !Number.isNaN(parsed.weightKg) ? parsed.weightKg : latestKg;
  const weightFocused = !!goal && WEIGHT_GOALS.includes(goal);
  // Live recommendation from what's on screen, so changing goal or body details updates it immediately.
  const valid = (n: number | null) => (n === null || Number.isNaN(n) ? null : n);
  const rec = recommendTarget({ goal, age: valid(parsed.age), heightCm: valid(parsed.heightCm), weightKg: currentKg, experience, waistCm });
  const recKg = rec.kind === 'target' || rec.kind === 'maintain' ? rec.targetKg : null;

  const onSave = () => {
    if (Object.keys(errors).length > 0) return setShowErrors(true);
    // Log a weigh-in only when the weight actually changed (display-rounded), so re-saving doesn’t add noise.
    const weightChanged = parsed.weightKg !== null && (latestKg === null || formatWeight(parsed.weightKg, unit) !== formatWeight(latestKg, unit));
    const roundedTarget = targetKg === null ? null : Math.round(targetKg * 100) / 100;
    const goalChanged = goal !== p.goal || roundedTarget !== (p.target_weight_kg === null ? null : Number(p.target_weight_kg));
    const startKg = parsed.weightKg ?? latestKg;
    save.mutate(
      {
        weightKg: weightChanged ? parsed.weightKg : null,
        profile: {
          goal,
          experience,
          equipment_access: access,
          session_minutes: minutes ? Number(minutes) : null,
          target_weight_kg: roundedTarget,
          ...(roundedTarget !== null && { target_declined_on: null }),
          birth_year: parsed.age === null ? null : birthYearFor(parsed.age),
          sex: parsed.sex,
          height_cm: parsed.heightCm === null ? null : Math.round(parsed.heightCm * 10) / 10,
          activity_level: parsed.activity,
          // A new goal or target restarts "since you started" from today’s weight.
          ...((goalChanged || p.goal_set_on === null) && startKg !== null && { goal_start_weight_kg: Math.round(startKg * 100) / 100, goal_set_on: toDay(new Date()) }),
        },
      },
      { onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/fitness')) },
    );
  };

  return (
    <Screen>
      <Header title="Edit My Fitness Goals" />
      <AppText variant="label" className="mb-6">
        Everything here is optional and private to your account. It’s used only to estimate your BMI, calories and nutrition targets.
      </AppText>

      <AppText variant="heading" className="mb-3">Main goal</AppText>
      <View className="gap-2">
        {GOAL_OPTIONS.map((g) => (
          <ChoiceCard key={g.value} compact title={g.title} body={g.body} selected={goal === g.value} onPress={() => setGoal(g.value)} />
        ))}
      </View>

      <Card className="mt-5 gap-3">
        <Field
          label={`Target weight (${unit}, optional)`}
          value={target}
          onChangeText={setTarget}
          placeholder={weightFocused ? 'e.g. your first milestone' : 'Not needed for this goal'}
          keyboardType="decimal-pad"
          inputMode="decimal"
          maxLength={6}
          error={showErrors ? errors.targetKg : undefined}
        />
        {recKg !== null && (
          <View className="flex-row flex-wrap items-center gap-2">
            <Chip label={`Use recommended ${formatWeight(recKg, unit)} ${unit}`} onPress={() => setTarget(formatWeight(recKg, unit))} />
            <AppText variant="caption" className="flex-1">{rec.headline}. Set any target you like.</AppText>
          </View>
        )}
        {!weightFocused && goal && (
          <AppText variant="caption">For this goal, strength, consistency and measurements say more than the scale. A target weight is optional.</AppText>
        )}
      </Card>

      <AppText variant="heading" className="mb-3 mt-8">Experience</AppText>
      <View className="self-start">
        <Segmented<Experience | ''>
          label="Experience"
          value={experience ?? ''}
          onChange={(e) => setExperience(e || null)}
          options={[{ value: 'beginner', label: 'Beginner' }, { value: 'intermediate', label: 'Intermediate' }, { value: 'advanced', label: 'Advanced' }]}
        />
      </View>

      <AppText variant="heading" className="mb-1 mt-8">Training setup</AppText>
      <AppText variant="caption" className="mb-3">Used to recommend programs that fit your equipment and schedule.</AppText>
      <View className="gap-4">
        <View className="gap-1.5">
          <AppText variant="label">Equipment</AppText>
          <View className="self-start">
            <Segmented<Access | ''>
              label="Equipment"
              value={access ?? ''}
              onChange={(a) => setAccess(a || null)}
              options={[{ value: 'full_gym', label: 'Full gym' }, { value: 'dumbbells', label: 'Dumbbells' }, { value: 'bodyweight', label: 'Bodyweight' }]}
            />
          </View>
        </View>
        <View className="gap-1.5">
          <AppText variant="label">Session length (minutes)</AppText>
          <View className="self-start">
            <Segmented<(typeof SESSION_OPTIONS)[number] | ''>
              label="Session length"
              value={(minutes as (typeof SESSION_OPTIONS)[number]) || ''}
              onChange={setMinutes}
              options={SESSION_OPTIONS.map((m) => ({ value: m, label: m }))}
            />
          </View>
        </View>
      </View>

      <AppText variant="heading" className="mb-3 mt-8">Body</AppText>
      <BodyFields draft={body} onChange={setBody} unit={unit} errors={showErrors ? errors : {}} />

      <View className="mt-8 gap-3">
        {showErrors && Object.keys(errors).length > 0 && <ErrorNote message="Fix the highlighted fields to save." />}
        {save.error && <ErrorNote message="Couldn’t save. Check your connection and try again." />}
        <Button title={save.isPending ? 'Saving…' : 'Save'} onPress={onSave} disabled={save.isPending} />
      </View>
    </Screen>
  );
}
