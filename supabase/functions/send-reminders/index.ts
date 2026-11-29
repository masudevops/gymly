// Workout reminders. Two actions:
//   { action: "send" }   from pg_cron, authenticated by the shared Vault secret (x-cron-secret header):
//                         sends a push to every due subscription and marks those users reminded today.
//   { action: "ensure" } from the app (signed-in user JWT): (re)registers the cron job with this
//                         function's public URL. Idempotent.
// Expired subscriptions (404/410 from the push service) are deleted.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
// Public URL the database should call; defaults to SUPABASE_URL (correct on hosted projects).
const PUBLIC_URL = Deno.env.get('REMINDERS_BASE_URL') ?? SUPABASE_URL;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const MESSAGES = [
  'Today’s session is waiting. Even a short workout keeps your streak going.',
  'Time to train. Future you will thank you.',
  'Your workout is on the schedule. Let’s get it done.',
];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const body = await req.json().catch(() => ({}));

  if (body.action === 'ensure') {
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    const { data, error } = token ? await admin.auth.getUser(token) : { data: { user: null }, error: true };
    if (error || !data.user) return json({ error: 'unauthorized' }, 401);
    const { error: cronError } = await admin.rpc('ensure_reminder_cron', { p_base_url: PUBLIC_URL });
    return cronError ? json({ error: 'could not schedule' }, 500) : json({ ok: true });
  }

  if (body.action === 'send') {
    const { data: secret } = await admin.rpc('reminders_cron_secret');
    if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'unauthorized' }, 401);

    const publicKey = Deno.env.get('VAPID_PUBLIC_KEY');
    const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
    if (!publicKey || !privateKey) return json({ error: 'push not configured' }, 500);
    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:support@mygymly.com', publicKey, privateKey);

    const { data: due, error } = await admin.rpc('due_reminders');
    if (error) return json({ error: 'query failed' }, 500);

    const reminded = new Set<string>();
    const expired: string[] = [];
    let sent = 0;
    const payload = JSON.stringify({
      title: 'Time to train',
      body: MESSAGES[new Date().getUTCDate() % MESSAGES.length],
      url: '/',
    });
    for (const row of due ?? []) {
      try {
        await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload, { TTL: 3600, urgency: 'normal' });
        sent += 1;
        reminded.add(row.user_id);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        console.error('push failed', status ?? '', (e as Error).message?.slice(0, 200));
        if (status === 404 || status === 410) expired.push(row.endpoint);
        else reminded.add(row.user_id); // transient failure: don't retry every 10 minutes today
      }
    }
    if (expired.length) await admin.from('push_subscriptions').delete().in('endpoint', expired);
    if (reminded.size) await admin.rpc('mark_reminded', { p_user_ids: [...reminded] });
    return json({ due: due?.length ?? 0, sent, removed: expired.length });
  }

  return json({ error: 'unknown action' }, 400);
});
