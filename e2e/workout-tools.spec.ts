import { expect, test } from '@playwright/test';

import { addExercises, signUp, tap, visibleText } from './helpers';

test('plates per side, warm-up ramp and swapping an exercise mid-workout', async ({ page }) => {
  await signUp(page, 'tools');
  await tap(page, 'Start empty workout');
  await addExercises(page, ['Barbell Bench Press']);

  await page.getByLabel('Set 1 weight').first().fill('100');
  await page.getByRole('button', { name: 'Plates', exact: true }).filter({ visible: true }).click();
  await expect(visibleText(page, /100 kg: 25 \+ 15 per side on a 20 kg bar/, false)).toBeVisible();

  await page.getByRole('button', { name: 'Warm-up', exact: true }).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: 'Warm-up set. Tap to make it a working set' }).filter({ visible: true })).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Warm-up', exact: true }).filter({ visible: true })).toHaveCount(0);

  // Tick one set, then swap: the done set stays with bench press, the rest move to the replacement.
  await page.getByLabel('Set 5 reps').first().fill('8');
  await page.getByLabel('Complete set 5').first().click();
  await page.getByRole('button', { name: 'Swap', exact: true }).filter({ visible: true }).first().click();
  await expect(visibleText(page, 'Works the same muscles')).toBeVisible();
  await page.getByRole('button', { name: 'Swap to Dumbbell Bench Press' }).filter({ visible: true }).click();
  await expect(visibleText(page, 'Dumbbell Bench Press')).toBeVisible();
  await expect(visibleText(page, 'Barbell Bench Press')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Plates', exact: true }).filter({ visible: true })).toHaveCount(1); // only the barbell lift
});
