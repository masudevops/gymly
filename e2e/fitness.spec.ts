import { expect, test, type Page } from '@playwright/test';

import { collectErrors, input, signUp, tap, uniqueEmail, visibleText } from './helpers';

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });

/** Body fields share labels between onboarding and Body profile; Field renders the label as text above the input. */
async function fillBody(page: Page, b: { age: string; weight: string; height: string; sex: string; activity: string }) {
  await input(page, 'e.g. 30').fill(b.age);
  await input(page, 'e.g. 80').fill(b.weight);
  await input(page, 'e.g. 178').fill(b.height);
  await page.getByRole('radio', { name: b.sex, exact: true }).filter({ visible: true }).click();
  await tap(page, b.activity);
}

test('onboarding body step feeds the fitness dashboard; a milestone sets the target', async ({ page }) => {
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
  const card = page.getByRole('button', { name: 'My fitness goals' }).filter({ visible: true });
  await expect(card).toContainText('Lose weight');
  await expect(card).toContainText('80 kg');
  await expect(card).toContainText('2,260'); // 20% deficit capped at 500 kcal from 2,760
  await card.click();

  await expect(visibleText(page, '24.7')).toBeVisible();
  await expect(visibleText(page, 'Healthy range')).toBeVisible();
  await expect(visibleText(page, '2,760')).toBeVisible();
  await expect(visibleText(page, '160 g', false).first()).toBeVisible(); // 2.0 g/kg protein in a deficit

  await page.getByRole('button', { name: 'Edit body profile and goals' }).filter({ visible: true }).click();
  await tap(page, 'Use 76 kg'); // 5% milestone
  await tap(page, 'Save');
  await expect(page).toHaveURL(/\/fitness$/);
  await expect(visibleText(page, '76 kg').first()).toBeVisible();
  await expect(visibleText(page, 'Projection')).toBeVisible();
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
});
