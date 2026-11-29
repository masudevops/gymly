import { expect, test, type Page } from '@playwright/test';

import { autoAcceptDialogs, collectErrors, input, signUp, sql, tap, uniqueEmail, visibleText } from './helpers';

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });

/** Body fields share labels between onboarding and Body profile; Field renders the label as text above the input. */
async function fillBody(page: Page, b: { age: string; weight: string; height: string; sex: string; activity: string }) {
  await input(page, 'e.g. 30').fill(b.age);
  await input(page, 'e.g. 80').fill(b.weight);
  await input(page, 'e.g. 178').fill(b.height);
  await page.getByRole('radio', { name: b.sex, exact: true }).filter({ visible: true }).click();
  await tap(page, b.activity);
}

test('onboarding body step feeds My Fitness Goals; accepting the recommended target sets it', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/sign-up');
  await input(page, 'you@example.com').fill(uniqueEmail('fitness'));
  await input(page, 'At least 8 characters').fill('Str0ngPass!');
  await tap(page, 'Create account');
  await expect(visibleText(page, 'Step 1 of 5')).toBeVisible({ timeout: 20_000 });
  await tap(page, 'Lose weight');
  await tap(page, 'Continue');
  await tap(page, 'Intermediate');
  await tap(page, 'Continue');
  await tap(page, 'Continue'); // days
  await tap(page, 'Continue'); // kg
  await expect(visibleText(page, 'About you (optional)')).toBeVisible();
  await fillBody(page, { age: '30', weight: '80', height: '180', sex: 'Male', activity: 'Moderately active' });
  await tap(page, "Let's go");
  await expect(visibleText(page, 'Start empty workout')).toBeVisible({ timeout: 20_000 });

  await tap(page, 'Profile');
  const card = page.getByRole('button', { name: 'My Fitness Goals', exact: true }).filter({ visible: true });
  await expect(card).toContainText('Lose weight');
  await expect(card).toContainText('80 kg');
  await expect(card).toContainText('2,260'); // 20% deficit capped at 500 kcal from 2,760
  await card.click();

  await expect(visibleText(page, '24.7').first()).toBeVisible(); // BMI card and the recommendation card
  await expect(visibleText(page, 'Healthy range')).toBeVisible();
  await expect(visibleText(page, '2,760')).toBeVisible();
  await expect(visibleText(page, '160 g', false).first()).toBeVisible(); // 2.0 g/kg protein in a deficit

  // Recommendation card: 5% first milestone (80 → 76 kg), projected BMI, reasons and three actions.
  await expect(visibleText(page, 'Recommended for you')).toBeVisible();
  await expect(visibleText(page, 'Lose about 5% as a first milestone')).toBeVisible();
  await expect(visibleText(page, '23.5')).toBeVisible(); // projected BMI at 76 kg
  await expect(visibleText(page, 'Continue without a weight target')).toBeVisible();
  await tap(page, 'Accept recommended goal');
  await expect(visibleText(page, 'Recommended for you')).toHaveCount(0);
  await expect(visibleText(page, '76 kg').first()).toBeVisible();
  await expect(visibleText(page, 'Projection')).toBeVisible();

  // Customize goes to the editor, which offers the same recommendation as a one-tap fill.
  await page.getByRole('button', { name: 'Edit My Fitness Goals' }).filter({ visible: true }).click();
  await expect(visibleText(page, 'Edit My Fitness Goals').first()).toBeVisible();
  await expect(visibleText(page, 'Use recommended 76 kg')).toBeVisible();
  expect(errors).toEqual([]);
});

test('minors get BMI without adult categories or calorie targets; invalid input is rejected', async ({ page }) => {
  await signUp(page, 'fitness-minor');
  await page.goto('/settings/body-profile');
  await fillBody(page, { age: '12', weight: '55', height: '165', sex: 'Prefer not to say', activity: 'Lightly active' });
  await tap(page, 'Save');
  await expect(visibleText(page, /Enter an age from 13 to 100/, false)).toBeVisible();

  await input(page, 'e.g. 30').fill('16');
  await tap(page, 'Save');
  await expect(page).toHaveURL(/\/fitness$/); // saving returns to the dashboard
  await expect(visibleText(page, 'Adult categories don’t apply under 18')).toBeVisible();
  await expect(visibleText(page, /Calorie targets are for adults/, false)).toBeVisible();
  await expect(field(page, 'Maintenance')).toHaveCount(0);
  await expect(visibleText(page, 'Weight targets are for adults')).toBeVisible();
  await expect(visibleText(page, 'Accept recommended goal')).toHaveCount(0);
});

test('performance goals skip the weight target, and the recommendation can be brought back', async ({ page }) => {
  const email = await signUp(page, 'perf');
  sql(`update public.profiles set goal = 'strength', birth_year = extract(year from now())::int - 35, sex = 'female', height_cm = 168, activity_level = 'light' where id = (select id from auth.users where email = '${email}');
       insert into public.body_measurements (user_id, measured_on, weight_kg) values ((select id from auth.users where email = '${email}'), current_date, 65);`);
  await page.goto('/fitness');
  await expect(visibleText(page, 'Focus on performance, not the scale')).toBeVisible();
  await tap(page, 'Continue without a weight target');
  await expect(visibleText(page, 'Recommended for you')).toHaveCount(0);
  await tap(page, 'Get a recommended target');
  await expect(visibleText(page, 'Focus on performance, not the scale')).toBeVisible();

  // Switching to fat loss in the editor recommends a milestone; customizing saves the user's own number.
  await tap(page, 'Customize my target');
  await tap(page, 'Lose weight');
  await expect(visibleText(page, /^Use recommended /, false)).toBeVisible();
  await input(page, 'e.g. your first milestone').fill('62');
  await tap(page, 'Save');
  await expect(page).toHaveURL(/\/fitness$/);
  await expect(visibleText(page, '62 kg').first()).toBeVisible();
  expect(sql(`select target_weight_kg::text || '|' || coalesce(target_declined_on::text, 'null') from public.profiles p join auth.users u on u.id = p.id where u.email = '${email}'`)).toBe('62.00|null');
});

test('log, edit and delete measurements with an optional waist; Progress shows the body summary', async ({ page }) => {
  autoAcceptDialogs(page);
  await signUp(page, 'measure');
  await page.goto('/body-weight');
  await input(page, 'e.g. 80.5').fill('82');
  await input(page, 'e.g. 84').fill('86');
  await tap(page, 'Save');
  const todayRow = page.getByRole('button', { name: /^Edit entry for / }).filter({ visible: true }).first();
  await expect(todayRow).toContainText('82 kg');
  await expect(todayRow).toContainText('waist 86 cm');

  // Edit today's entry: the form loads both values, so changing weight keeps the waist.
  await todayRow.click();
  await input(page, 'e.g. 80.5').fill('81.5');
  await tap(page, 'Save');
  await expect(todayRow).toContainText('81.5 kg');
  await expect(todayRow).toContainText('waist 86 cm');

  await tap(page, 'Yesterday');
  await input(page, 'e.g. 80.5').fill('82.4');
  await tap(page, 'Save');
  await expect(page.getByRole('button', { name: /^Edit entry for / }).filter({ visible: true })).toHaveCount(2);

  await page.goto('/progress');
  await expect(visibleText(page, 'Weekly average')).toBeVisible();
  await expect(visibleText(page, '86 cm')).toBeVisible();

  await page.goto('/body-weight');
  await page.getByRole('button', { name: /^Delete entry for / }).filter({ visible: true }).last().click();
  await expect(page.getByRole('button', { name: /^Edit entry for / }).filter({ visible: true })).toHaveCount(1);
});

test('recommendations respect equipment and explain why', async ({ page }) => {
  const email = await signUp(page, 'equip', { experience: 'Intermediate', days: 3 });
  sql(`update public.profiles set equipment_access = 'dumbbells', session_minutes = 45 where id = (select id from auth.users where email = '${email}')`);
  await page.goto('/programs');
  await page.getByRole('radio', { name: '3 days per week' }).filter({ visible: true }).click();
  // The intermediate 3-day plan needs barbells, so the dumbbell plan gets the badge.
  const badge = page.locator('div').filter({ hasText: 'Recommended for you' }).filter({ hasText: 'Home Dumbbell Builder' }).filter({ hasNotText: '3-Day Strength Base' });
  await expect(badge.filter({ visible: true }).first()).toBeVisible();
  await expect(visibleText(page, /because it fits 3 days a week.*dumbbells at home/, false)).toBeVisible();
});

test('check-in suggests a calorie tweak from a stalled trend; sample day and insights show', async ({ page }) => {
  const email = await signUp(page, 'checkin');
  const uid = `(select id from auth.users where email = '${email}')`;
  // Fat loss goal with four weeks of flat weigh-ins: the trend stalls, so a small cut is suggested.
  sql(`update public.profiles set goal = 'fat_loss', birth_year = extract(year from now())::int - 30, sex = 'male', height_cm = 180, activity_level = 'moderate' where id = ${uid};
       insert into public.body_measurements (user_id, measured_on, weight_kg) select ${uid}, current_date - g, 80 + (g % 2) * 0.2 from generate_series(0, 28, 2) g;`);
  await page.goto('/fitness');
  await expect(visibleText(page, '2,260')).toBeVisible();
  await expect(visibleText(page, /weight isn’t trending down yet/, false)).toBeVisible();
  await tap(page, 'Apply −150 kcal a day');
  await expect(visibleText(page, /Includes your −150 kcal check-in adjustment/, false)).toBeVisible();
  await expect(visibleText(page, '2,110')).toBeVisible();
  // No stacking: the next suggestion waits for the change to play out.
  await expect(visibleText(page, /Give it about 14 more days/, false)).toBeVisible();
  await tap(page, 'Reset');
  await expect(visibleText(page, '2,260')).toBeVisible();

  await tap(page, 'Show a sample day');
  await expect(visibleText(page, 'Breakfast')).toBeVisible();
  await expect(visibleText(page, 'Room to build consistency')).toBeVisible();
});
