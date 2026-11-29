-- Workout reminders via Web Push. Browsers register push subscriptions (one per device); a pg_cron job
-- calls the send-reminders Edge Function every 10 minutes, which sends to users whose reminder time has
-- come on a chosen day and who haven't trained yet today.
--
-- Secrets: the cron job and the function share a random secret kept in Vault, generated here and never
-- handled by people. The function registers the cron job with its own URL (ensure_reminder_cron), so no
-- environment-specific URL lives in a migration.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ─── Reminder settings ──────────────────────────────────────────────────────
alter table public.profiles
  add column reminders_enabled boolean not null default false,
  -- ISO weekdays: 1 = Monday … 7 = Sunday.
  add column reminder_days smallint[] not null default '{}' check (reminder_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  -- Times past 23:00 aren't offered (the send window would cross midnight).
  add column reminder_time time not null default '18:00' check (reminder_time between '04:00' and '23:00'),
  add column time_zone text check (char_length(time_zone) <= 64),
  add column last_reminded_on date;

-- ─── Push subscriptions (one row per browser/device) ────────────────────────
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "own push subscriptions" on public.push_subscriptions
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- ─── Shared cron secret (Vault) ─────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'reminders_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'reminders_cron_secret',
      'Shared secret between pg_cron and the send-reminders Edge Function');
  end if;
end $$;

-- ─── Functions for the Edge Function (service role only) ────────────────────
create function public.reminders_cron_secret() returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret'
$$;

-- (Re)creates the 10-minute schedule pointing at the function's own public URL. Idempotent.
create function public.ensure_reminder_cron(p_base_url text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_base_url !~ '^https?://[^ ]+$' then raise exception 'invalid base url'; end if;
  perform cron.schedule(
    'send-workout-reminders',
    '*/10 * * * *',
    format(
      $cmd$select net.http_post(
        url := %L,
        headers := jsonb_build_object('Content-Type', 'application/json',
          'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret')),
        body := '{"action":"send"}'::jsonb,
        timeout_milliseconds := 10000)$cmd$,
      rtrim(p_base_url, '/') || '/functions/v1/send-reminders')
  );
end $$;

-- Subscriptions due now: reminders on, today is a chosen day in the user's time zone, the reminder time
-- passed within the last 30 minutes, not already reminded today, and no workout logged today.
create function public.due_reminders(p_now timestamptz default now())
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  with users as (
    select p.id,
           p.reminder_days,
           p.reminder_time,
           p.last_reminded_on,
           -- Unknown zone names fall back to UTC rather than failing the whole batch.
           case when exists (select 1 from pg_catalog.pg_timezone_names t where t.name = p.time_zone) then p.time_zone else 'UTC' end as tz
    from public.profiles p
    where p.reminders_enabled and cardinality(p.reminder_days) > 0
  ), local as (
    select u.*, (p_now at time zone u.tz) as local_ts from users u
  )
  select l.id, s.endpoint, s.p256dh, s.auth
  from local l
  join public.push_subscriptions s on s.user_id = l.id
  where extract(isodow from l.local_ts)::smallint = any (l.reminder_days)
    and l.local_ts::time >= l.reminder_time
    and l.local_ts::time < l.reminder_time + interval '30 minutes'
    and l.last_reminded_on is distinct from l.local_ts::date
    and not exists (
      select 1 from public.workouts w where w.user_id = l.id and (w.started_at at time zone l.tz)::date = l.local_ts::date
    )
$$;

create function public.mark_reminded(p_user_ids uuid[], p_now timestamptz default now()) returns void
language sql security definer set search_path = '' as $$
  update public.profiles p
  set last_reminded_on = (p_now at time zone
    case when exists (select 1 from pg_catalog.pg_timezone_names t where t.name = p.time_zone) then p.time_zone else 'UTC' end)::date
  where p.id = any (p_user_ids)
$$;

revoke execute on function public.reminders_cron_secret(), public.ensure_reminder_cron(text),
  public.due_reminders(timestamptz), public.mark_reminded(uuid[], timestamptz) from public, anon, authenticated;
grant execute on function public.reminders_cron_secret(), public.ensure_reminder_cron(text),
  public.due_reminders(timestamptz), public.mark_reminded(uuid[], timestamptz) to service_role;
