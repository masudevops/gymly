import { expect, test } from '@playwright/test';

import { addExercises, signUp, tap, visibleText } from './helpers';

test('supersets: link two exercises, rest only after the last one, unlink', async ({ page }) => {
  await signUp(page, 'superset');
  await tap(page, 'Start empty workout');
  await addExercises(page, ['Dumbbell Bench Press', 'One-Arm Dumbbell Row']);

  await page.getByRole('button', { name: 'Superset', exact: true }).filter({ visible: true }).first().click();
  await expect(visibleText(page, 'Superset A · go straight to the next')).toBeVisible();
  await expect(visibleText(page, 'Superset A · rest after this one')).toBeVisible();

  // First exercise: no rest timer. Second (last in the superset): rest starts.
  const weights = page.getByLabel('Set 1 weight').filter({ visible: true });
  const reps = page.getByLabel('Set 1 reps').filter({ visible: true });
  const done = page.getByLabel('Complete set 1').filter({ visible: true });
  await weights.nth(0).fill('30');
  await reps.nth(0).fill('10');
  await done.nth(0).click();
  await expect(page.getByRole('button', { name: 'Skip rest' })).toHaveCount(0);
  await weights.nth(1).fill('30');
  await reps.nth(1).fill('10');
  await done.nth(1).click();
  await expect(page.getByRole('button', { name: 'Skip rest' }).filter({ visible: true })).toBeVisible();

  await page.getByRole('button', { name: 'Unlink', exact: true }).filter({ visible: true }).first().click();
  await expect(visibleText(page, /^Superset A/, false)).toHaveCount(0);
});
