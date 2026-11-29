import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ChoiceCard as Option, ErrorNote, Field } from '@/components/form';
import { AppText, Button, Screen } from '@/components/ui';
import { useSaveBodyProfile } from '@/features/fitness/api';
import { BodyFields } from '@/features/fitness/body-fields';
import { emptyDraft, parseDraft } from '@/features/fitness/draft';
import { GOAL_OPTIONS } from '@/features/fitness/model';
import { birthYearFor, validateBody } from '@/lib/body';
import type { Enums } from '@/lib/database.types';
import { cn } from '@/lib/cn';
import { toDay } from '@/lib/dates';

type Goal = Enums<'training_goal'>;
type Experience = Enums<'experience_level'>;
type Unit = Enums<'unit_system'>;

const EXPERIENCE: { value: Experience; title: string; body: string }[] = [
  { value: 'beginner', title: 'Beginner', body: 'Less than a year of regular training.' },
  { value: 'intermediate', title: 'Intermediate', body: '1–3 years, comfortable with the main lifts.' },
  { value: 'advanced', title: 'Advanced', body: '3+ years of structured training.' },
];

export default function OnboardingScreen() {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<Goal | null>(null);
  const [experience, setExperience] = useState<Experience | null>(null);
  const [days, setDays] = useState(3);
  const [unit, setUnit] = useState<Unit>('kg');
  const [body, setBody] = useState(emptyDraft);
  const [showErrors, setShowErrors] = useState(false);
  const update = useSaveBodyProfile();

  const parsed = parseDraft(body, unit);
  const bodyErrors = validateBody(parsed);

  const steps = [
    {
      title: "What's your main goal?",
      valid: !!goal,
      body: (
        <View className="gap-3">
          <Field label="Your name (optional)" value={name} onChangeText={setName} placeholder="What should we call you?" maxLength={60} />
          <View className="h-2" />
          {GOAL_OPTIONS.map((g) => (
            <Option key={g.value} title={g.title} body={g.body} selected={goal === g.value} onPress={() => setGoal(g.value)} />
          ))}
        </View>
      ),
    },
    {
      title: 'How experienced are you?',
      valid: !!experience,
      body: (
        <View className="gap-3">
          {EXPERIENCE.map((e) => (
            <Option key={e.value} title={e.title} body={e.body} selected={experience === e.value} onPress={() => setExperience(e.value)} />
          ))}
        </View>
      ),
    },
    {
      title: 'How many days a week will you train?',
      valid: true,
      body: (
        <View className="flex-row flex-wrap gap-3">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <Pressable
              key={d}
              accessibilityRole="radio"
              aria-checked={days === d}
              onPress={() => setDays(d)}
              className={cn('h-16 w-16 items-center justify-center rounded-2xl border', days === d ? 'border-volt bg-volt' : 'border-line bg-surface')}
            >
              <AppText variant="title" className={days === d ? 'text-ink' : 'text-fg'}>{d}</AppText>
            </Pressable>
          ))}
        </View>
      ),
    },
    {
      title: 'Which units do you lift in?',
      valid: true,
      body: (
        <View className="gap-3">
          <Option title="Kilograms (kg)" selected={unit === 'kg'} onPress={() => setUnit('kg')} />
          <Option title="Pounds (lb)" selected={unit === 'lb'} onPress={() => setUnit('lb')} />
          <AppText variant="caption">You can change this any time in your profile.</AppText>
        </View>
      ),
    },
    {
      title: 'About you (optional)',
      valid: true,
      body: (
        <View className="gap-5">
          <AppText variant="label">
            Used only to estimate your BMI, calories and nutrition targets. Skip anything you’d rather not share; you can add it later in Profile.
          </AppText>
          <BodyFields draft={body} onChange={setBody} unit={unit} errors={showErrors ? bodyErrors : {}} />
        </View>
      ),
    },
  ];

  const current = steps[step];
  const last = step === steps.length - 1;

  const finish = (withBody: boolean) => {
    if (withBody && Object.keys(bodyErrors).length > 0) return setShowErrors(true);
    const b = withBody ? parsed : null;
    update.mutate({
      weightKg: b?.weightKg ?? null,
      profile: {
        display_name: name.trim() || null,
        goal,
        experience,
        training_days: days,
        unit,
        onboarded_at: new Date().toISOString(),
        ...(b && {
          birth_year: b.age === null ? null : birthYearFor(b.age),
          sex: b.sex,
          height_cm: b.heightCm,
          activity_level: b.activity,
          ...(b.weightKg !== null && { goal_start_weight_kg: Math.round(b.weightKg * 100) / 100, goal_set_on: toDay(new Date()) }),
        }),
      },
    });
  };

  const next = () => (last ? finish(true) : setStep(step + 1));

  return (
    <Screen className="flex-1">
      <View className="mb-8 flex-row gap-2">
        {steps.map((_, i) => (
          <View key={i} className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-volt' : 'bg-raised')} />
        ))}
      </View>
      <AppText variant="label">Step {step + 1} of {steps.length}</AppText>
      <AppText variant="title" className="mb-6 mt-1">{current.title}</AppText>
      {current.body}
      <View className="mt-8 gap-3">
        {update.error && <ErrorNote message="Couldn't save your profile. Check your connection and try again." />}
        {showErrors && Object.keys(bodyErrors).length > 0 && <ErrorNote message="Fix the highlighted fields, or skip this step." />}
        <Button title={last ? (update.isPending ? 'Saving…' : "Let's go") : 'Continue'} onPress={next} disabled={!current.valid || update.isPending} />
        {last && <Button title="Skip for now" variant="secondary" onPress={() => finish(false)} disabled={update.isPending} />}
        {step > 0 && <Button title="Back" variant="ghost" onPress={() => setStep(step - 1)} />}
      </View>
    </Screen>
  );
}
