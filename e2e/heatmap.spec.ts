import { expect, test } from '@playwright/test';

import { signUp, sql, visibleText } from './helpers';

test('Progress muscle heatmap shades this week’s training and lists untrained muscles', async ({ page }) => {
  const email = await signUp(page, 'heatmap');
  sql(`do $$ declare u uuid := (select id from auth.users where email = '${email}'); w uuid; we uuid;
    begin
      insert into public.workouts (user_id, name, started_at, finished_at) values (u, 'Push', now() - interval '1 hour', now()) returning id into w;
      insert into public.workout_exercises (workout_id, exercise_id, position)
        values (w, (select id from public.exercises where owner_id is null and name = 'Barbell Bench Press'), 0) returning id into we;
      insert into public.workout_sets (workout_exercise_id, position, weight_kg, reps) select we, g, 60, 8 from generate_series(0, 3) g;
    end $$;`);
  await page.goto('/progress');
  await expect(visibleText(page, 'Muscle heatmap')).toBeVisible();
  // 4 bench sets: chest 4 (3–6 band), front delts and triceps 2 each (half sets).
  await expect(page.getByRole('img', { name: /this week\. Chest 4, Front delts 2, Triceps 2\./ }).filter({ visible: true })).toBeVisible();
  await expect(visibleText(page, /Chest \(4\)/, false)).toBeVisible();
  await expect(visibleText(page, /Quads/, false).first()).toBeVisible(); // in the untrained list
  await page.getByRole('radio', { name: 'Last week' }).filter({ visible: true }).click();
  await expect(visibleText(page, 'No working sets last week.')).toBeVisible();
});
