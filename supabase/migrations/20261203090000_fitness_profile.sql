-- Personal fitness profile (all optional): body details for BMI / BMR / TDEE estimates, a body-composition
-- goal and a target weight. Derived numbers (BMI, calories, macros) are computed in the app, never stored.
-- Current weight stays in body_measurements (latest weigh-in). Profile RLS ("own profile") already limits
-- every column to its owner, and account deletion cascades.

alter type public.training_goal add value if not exists 'fat_loss';
alter type public.training_goal add value if not exists 'recomposition';

-- 'unspecified' uses the midpoint of the Mifflin-St Jeor constants, so sex is never required.
create type public.sex as enum ('male', 'female', 'unspecified');
create type public.activity_level as enum ('sedentary', 'light', 'moderate', 'active', 'very_active');

alter table public.profiles
  -- Birth year rather than a birth date: enough for the age term, and less personal data.
  add column birth_year smallint check (birth_year between 1900 and 2100),
  add column sex public.sex,
  add column height_cm numeric(4, 1) check (height_cm between 100 and 250),
  add column activity_level public.activity_level,
  add column target_weight_kg numeric(5, 2) check (target_weight_kg between 20 and 400),
  -- Snapshot when the goal or target was last set, for "lost / gained since you started".
  add column goal_start_weight_kg numeric(5, 2) check (goal_start_weight_kg between 20 and 400),
  add column goal_set_on date;
