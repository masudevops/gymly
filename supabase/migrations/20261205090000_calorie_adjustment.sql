-- Fitness goals phase 3: a user-accepted calorie adjustment on top of the estimated target.
-- Set only when the user accepts a check-in suggestion (or resets it); the app never changes it on its own.
-- calorie_adjusted_on lets check-ins wait a couple of weeks before suggesting another change.
alter table public.profiles
  add column calorie_adjustment smallint not null default 0 check (calorie_adjustment between -500 and 500),
  add column calorie_adjusted_on date;
