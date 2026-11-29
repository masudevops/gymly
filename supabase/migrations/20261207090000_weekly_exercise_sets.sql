-- Working sets per exercise per week, with each exercise's muscle data, for the Progress muscle heatmap.
-- The app maps exercises to regions (including the coarse fallback for custom exercises), so this stays
-- a plain aggregate. Invoker rights: RLS limits it to the caller's own workouts.
create function public.weekly_exercise_sets(p_weeks integer, p_tz text)
returns table (
  week_start date, exercise_id uuid, primary_muscle public.muscle_group, secondary_muscles public.muscle_group[],
  primary_regions public.muscle_region[], secondary_regions public.muscle_region[], sets bigint
)
language sql stable security invoker set search_path = '' as $$
  select date_trunc('week', w.started_at at time zone p_tz)::date, e.id, e.primary_muscle, e.secondary_muscles,
         e.primary_regions, e.secondary_regions, count(*)
  from public.workouts w
  join public.workout_exercises we on we.workout_id = w.id
  join public.exercises e on e.id = we.exercise_id
  join public.workout_sets s on s.workout_exercise_id = we.id and not s.is_warmup
  where w.user_id = (select auth.uid())
    and w.started_at >= date_trunc('week', now() at time zone p_tz) at time zone p_tz - make_interval(weeks => greatest(p_weeks, 1) - 1)
  group by 1, 2
  order by 1
$$;

revoke execute on function public.weekly_exercise_sets(integer, text) from public, anon;
grant execute on function public.weekly_exercise_sets(integer, text) to authenticated;
