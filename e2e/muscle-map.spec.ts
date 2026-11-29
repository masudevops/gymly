import { expect, test } from '@playwright/test';

import { collectErrors, signUp, sql, tap, visibleText } from './helpers';

test('Classic 4-Day Split is featured, listed under 4 days, and shows muscles per session', async ({ page }) => {
  const errors = collectErrors(page);
  await signUp(page, 'classic', { goal: 'Build muscle', experience: 'Intermediate', days: 4 });
  await tap(page, 'Programs');

  // Once in the Featured carousel, once in the 4-day list, recommended for a muscle goal (hybrid plan beats a strength one).
  await expect(visibleText(page, 'Classic 4-Day Split')).toHaveCount(2);
  const recommended = page.locator('div').filter({ hasText: 'Recommended for you' }).filter({ hasText: 'Classic 4-Day Split' }).filter({ hasNotText: 'Upper / Lower Strength' });
  await expect(recommended.filter({ visible: true }).first()).toBeVisible();

  await tap(page, 'Classic 4-Day Split');
  await expect(visibleText(page, 'Build strength. Build your physique.').first()).toBeVisible();
  await expect(page.getByRole('img', { name: /^Muscle map\. Primary: .*Lats/ }).filter({ visible: true })).toBeVisible();

  // Session maps are collapsed until asked for.
  await expect(visibleText(page, /^Primary: Chest, Upper chest and Triceps$/, false)).toHaveCount(0);
  await page.getByRole('button', { name: 'Muscles' }).filter({ visible: true }).first().click();
  await expect(visibleText(page, /Chest, Upper chest and Triceps/, false)).toBeVisible();
  await expect(visibleText(page, /Front delts/, false).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('exercise detail lists primary and secondary muscles; history shows muscles worked', async ({ page }) => {
  const email = await signUp(page, 'muscles');
  const benchId = sql("select id from public.exercises where owner_id is null and name = 'Barbell Bench Press'");
  await page.goto(`/exercise/${benchId}`);
  await expect(page.getByRole('img', { name: 'Muscle map. Primary: Chest. Secondary: Front delts and Triceps.' }).filter({ visible: true })).toBeVisible();

  const workoutId = sql(`with w as (
      insert into public.workouts (user_id, name, started_at, finished_at)
      values ((select id from auth.users where email = '${email}'), 'Pull day', now() - interval '2 hours', now() - interval '1 hour') returning id
    ), we as (
      insert into public.workout_exercises (workout_id, exercise_id, position)
      select w.id, (select id from public.exercises where owner_id is null and name = 'Lat Pulldown'), 0 from w returning id
    ), s as (
      insert into public.workout_sets (workout_exercise_id, position, weight_kg, reps) select we.id, 0, 50, 10 from we
    )
    select id from w;`);
  await page.goto(`/history/${workoutId}`);
  await page.getByRole('button', { name: 'Muscles worked' }).filter({ visible: true }).click();
  await expect(page.getByRole('img', { name: 'Muscle map. Primary: Lats. Secondary: Biceps and Upper back.' }).filter({ visible: true })).toBeVisible();
});
