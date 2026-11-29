import { router } from 'expo-router';
import { Activity, Flame, Footprints, Pencil, Scale, TrendingDown, TrendingUp } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { ErrorNote, Header, IconButton, Loading } from '@/components/form';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { useFitness } from '@/features/fitness/api';
import { BmiScale, MacroBar, StatTile, WeightGoalBar } from '@/features/fitness/components';
import { AdjustmentNote, CheckInSection, InsightsSection, SampleDay } from '@/features/fitness/insights';
import { goalTitle } from '@/features/fitness/model';
import { ShowRecommendationLink, TargetRecommendationCard, UpdatedSuggestion } from '@/features/fitness/target-card';
import { BMI_BANDS } from '@/lib/body';
import { suggestsUpdate } from '@/lib/target';
import { formatWeight } from '@/lib/format';
import { colors } from '@/theme/tokens';

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card className="mt-4 gap-4">
      <View className="flex-row items-center gap-2">
        {icon}
        <AppText variant="heading">{title}</AppText>
      </View>
      {children}
    </Card>
  );
}

const Fine = ({ children }: { children: ReactNode }) => <AppText variant="caption" className="leading-5 text-muted">{children}</AppText>;

/** My Fitness Goals: weight vs target, BMI, energy and nutrition targets, activity. All estimates. */
export default function FitnessScreen() {
  const { profile: p, summary: s, isPending, error } = useFitness();
  // Captured once per visit; render must stay pure for the React Compiler.
  const [now] = useState(() => Date.now());
  if (isPending) return <Screen><Header title="My Fitness Goals" /><Loading /></Screen>;
  if (error || !p || !s) return <Screen><Header title="My Fitness Goals" /><ErrorNote message="Couldn’t load your profile." /></Screen>;
  const unit = p.unit;
  const kg = (v: number | null) => (v === null ? '—' : `${formatWeight(v, unit)} ${unit}`);
  const change = s.changeKg;
  const edit = () => router.push('/settings/body-profile');
  const rec = s.recommendation;
  const showCard = s.targetKg === null && !p.target_declined_on;

  return (
    <Screen>
      <Header
        title="My Fitness Goals"
        right={
          <IconButton label="Edit My Fitness Goals" onPress={edit}>
            <Pencil color={colors.fg} size={19} />
          </IconButton>
        }
      />
      <AppText variant="caption" className="font-semibold uppercase tracking-wider text-volt">{goalTitle(p.goal)}</AppText>
      <AppText variant="label" className="mt-1">Estimates to guide you, not medical advice. Strength, consistency and measurements matter as much as the scale.</AppText>

      {s.missing.length > 0 && !(showCard && rec.kind === 'unavailable' && rec.missing.some((m) => m !== 'goal')) && (
        <Card className="mt-4 gap-3 border-volt/40">
          <AppText variant="heading">Complete your profile</AppText>
          <AppText variant="label">Add your {s.missing.join(', ')} to see calorie and nutrition estimates.</AppText>
          <Button title="Add details" variant="secondary" onPress={edit} />
        </Card>
      )}

      {showCard && <TargetRecommendationCard rec={rec} s={s} unit={unit} />}

      <Section icon={<Scale color={colors.iris} size={18} />} title="Weight">
        <View className="flex-row flex-wrap gap-2">
          <StatTile label="Start" value={kg(s.startKg)} sub={p.goal_set_on ? `since ${new Date(`${p.goal_set_on}T00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : undefined} />
          <StatTile label="Current" value={kg(s.currentKg)} />
          <StatTile label="Target" value={kg(s.targetKg)} />
        </View>
        {change !== null && Math.abs(change) >= 0.05 && (
          <View className="flex-row items-center gap-2">
            {change < 0 ? <TrendingDown color={colors.volt} size={16} /> : <TrendingUp color={colors.volt} size={16} />}
            <AppText variant="label" className="text-fg">
              {change < 0 ? 'Lost' : 'Gained'} {formatWeight(Math.abs(change), unit)} {unit} so far (recorded)
            </AppText>
          </View>
        )}
        <WeightGoalBar startKg={s.startKg} currentKg={s.currentKg} targetKg={s.targetKg} unit={unit} />
        {s.timeline && s.timeline.weeks && (
          <View className="rounded-xl border border-dashed border-line p-3">
            <AppText variant="caption" className="font-semibold uppercase tracking-wider">Projection</AppText>
            <AppText variant="label" className="mt-1 text-fg">
              About {s.timeline.weeks[0]}–{s.timeline.weeks[1]} weeks at a sustainable pace ({s.timeline.direction === 'lose' ? '0.5–1% of body weight a week' : 'about 0.15–0.25 kg a week'}).
            </AppText>
            <Fine>Real progress is rarely a straight line; plateaus are normal. This isn’t a promise or a deadline.</Fine>
          </View>
        )}
        {s.timeline?.direction === 'at_target' && <AppText variant="label" className="text-success">You’re at your target. Consider maintenance or a new goal.</AppText>}
        {s.targetKg !== null && (rec.kind === 'target' || rec.kind === 'maintain') && suggestsUpdate(s.targetKg, rec) && (
          <UpdatedSuggestion rec={rec} currentKg={s.currentKg} unit={unit} />
        )}
        {s.targetKg === null && p.target_declined_on && (
          <>
            <Fine>No weight target: track strength, consistency and measurements in Progress.</Fine>
            <ShowRecommendationLink />
          </>
        )}
        <Button title="Log weight" variant="ghost" onPress={() => router.push('/body-weight')} className="self-start" />
      </Section>

      {s.bmi !== null && (
        <Section icon={<Activity color={colors.iris} size={18} />} title="BMI">
          <View className="flex-row items-baseline gap-3">
            <AppText variant="stat">{s.bmi}</AppText>
            <AppText variant="label" className="text-fg">
              {s.bmiCategory ? BMI_BANDS.find((b) => b.category === s.bmiCategory)!.label : s.minor ? 'Adult categories don’t apply under 18' : 'Add your age to see the category'}
            </AppText>
          </View>
          <BmiScale value={s.bmi} />
          <Fine>
            BMI compares weight with height. It can’t tell muscle from fat, so muscular people often read high, and it isn’t a diagnosis.
            {s.minor ? ' For under-18s, BMI is judged against age- and sex-specific growth charts by a health professional.' : ''}
          </Fine>
        </Section>
      )}

      {s.minor ? (
        <Section icon={<Flame color={colors.iris} size={18} />} title="Nutrition targets">
          <AppText variant="label">
            Calorie targets are for adults. If you’re under 18, focus on regular meals, enough protein and good sleep, and talk to a parent, doctor or dietitian before changing how much you eat.
          </AppText>
        </Section>
      ) : (
        s.calories &&
        s.macros && (
          <Section icon={<Flame color={colors.iris} size={18} />} title="Nutrition targets">
            <View className="flex-row flex-wrap gap-2">
              <StatTile label="Maintenance" value={`${s.calories.maintenance.toLocaleString('en-US')}`} sub="kcal / day" />
              <StatTile
                label="Suggested intake"
                value={`${s.calories.kcal.toLocaleString('en-US')}`}
                sub={s.calories.change === 0 ? 'kcal / day' : `kcal (${s.calories.change > 0 ? '+' : '−'}${Math.abs(s.calories.change)})`}
              />
            </View>
            <AppText variant="label">{s.calories.note}</AppText>
            <AdjustmentNote adjustment={s.calories.adjustment} />
            <View className="gap-3">
              <MacroBar label="Protein" grams={s.macros.proteinG} kcalPerGram={4} total={s.calories.kcal} />
              <MacroBar label="Carbohydrates" grams={s.macros.carbsG} kcalPerGram={4} total={s.calories.kcal} />
              <MacroBar label="Fat" grams={s.macros.fatG} kcalPerGram={9} total={s.calories.kcal} />
            </View>
            <Fine>
              Estimated with the Mifflin-St Jeor equation{p.sex === 'unspecified' ? ' (midpoint version, so a little less precise)' : ''} and your activity level. Use it as a starting point: if your weight trend over 2–3 weeks doesn’t match your goal, adjust by 100–200 kcal. Not medical or dietary advice; check with a professional if you have a health condition.
            </Fine>
          </Section>
        )
      )}

      {!s.minor && s.calories && s.macros && p.goal && <CheckInSection goal={p.goal} adjustment={p.calorie_adjustment} adjustedOn={p.calorie_adjusted_on} unit={unit} now={now} />}
      {!s.minor && s.calories && s.macros && <SampleDay kcal={s.calories.kcal} proteinG={s.macros.proteinG} />}
      <InsightsSection goal={p.goal} plannedPerWeek={p.training_days} now={now} />

      <Section icon={<Footprints color={colors.iris} size={18} />} title="Activity">
        <View className="flex-row flex-wrap gap-2">
          <StatTile label="Daily steps" value={`${s.activity.steps[0] / 1000}–${s.activity.steps[1] / 1000}k`} />
          <StatTile label="Active minutes" value={`${s.activity.weeklyMinutes[0]}–${s.activity.weeklyMinutes[1]}`} sub="per week" />
          <StatTile label="Strength training" value={`${s.trainingDays[0]}–${s.trainingDays[1]} days`} sub={s.plannedDays ? `you plan ${s.plannedDays}` : 'per week'} />
        </View>
        <Fine>Active minutes follow the WHO guideline for adults: moderate activity such as brisk walking or cycling, on top of strength training.</Fine>
      </Section>
    </Screen>
  );
}
