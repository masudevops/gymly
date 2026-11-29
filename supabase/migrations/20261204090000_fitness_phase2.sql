-- Fitness goals phase 2: optional waist measurements and training preferences for recommendations.
-- Owner-only RLS on both tables already covers the new columns.

-- Waist is optional per entry; a row may now hold weight, waist or both.
alter table public.body_measurements
  add column waist_cm numeric(5, 1) check (waist_cm between 40 and 250);

create type public.equipment_access as enum ('full_gym', 'dumbbells', 'bodyweight');

alter table public.profiles
  add column equipment_access public.equipment_access,
  add column session_minutes smallint check (session_minutes between 20 and 120);
