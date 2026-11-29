import { expect, test } from '@playwright/test';

import { signUp, sql, tap, visibleText } from './helpers';

// Headless Chromium can't reach a real push service, so the browser push APIs are replaced with a fake
// that behaves like a successful subscription. The server side is covered separately (Edge Function).
const fakePush = () => {
  let sub: unknown = null;
  const fakeSub = {
    endpoint: 'https://push.example.test/sub/1',
    toJSON: () => ({ endpoint: 'https://push.example.test/sub/1', keys: { p256dh: 'test-p256dh', auth: 'test-auth' } }),
    unsubscribe: async () => ((sub = null), true),
  };
  const reg = { pushManager: { getSubscription: async () => sub, subscribe: async () => ((sub = fakeSub), fakeSub) } };
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg },
  });
};

test('turn on workout reminders, change the schedule, turn them off', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  await page.addInitScript(fakePush);
  const email = await signUp(page, 'remind');
  const who = `(select id from auth.users where email = '${email}')`;

  await tap(page, 'Profile');
  await expect(visibleText(page, 'Workout reminders')).toBeVisible();
  await tap(page, 'Workout reminders');
  await expect(visibleText(page, 'Off')).toBeVisible();

  await page.getByRole('switch', { name: 'Workout reminders' }).filter({ visible: true }).click();
  await expect(visibleText(page, 'Mon, Wed, Fri at 6:00 PM')).toBeVisible(); // default days from 3 training days
  expect(sql(`select reminders_enabled || ' ' || array_to_string(reminder_days, ',') || ' ' || reminder_time from public.profiles where id = ${who}`)).toBe('true 1,3,5 18:00:00');
  expect(sql(`select endpoint from public.push_subscriptions where user_id = ${who}`)).toBe('https://push.example.test/sub/1');

  await page.getByRole('button', { name: 'Later' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Sat', exact: true }).filter({ visible: true }).click();
  await tap(page, 'Save schedule');
  await expect(visibleText(page, 'Mon, Wed, Fri, Sat at 6:30 PM')).toBeVisible();

  await page.getByRole('switch', { name: 'Workout reminders' }).filter({ visible: true }).click();
  await expect(visibleText(page, 'Off')).toBeVisible();
  expect(sql(`select count(*) from public.push_subscriptions where user_id = ${who}`)).toBe('0');
});
