-- Remembers "Continue without a weight target" so the recommendation card doesn't keep reappearing.
-- Cleared when the user accepts or sets a target, or asks for a recommendation again.
alter table public.profiles add column target_declined_on date;
