-- Detailed muscle regions for the anatomy map, and the Classic 4-Day Split.
-- The coarse primary_muscle / secondary_muscles stay as they are (filters, weekly volume); regions add
-- the finer detail the muscle map draws. Custom exercises leave regions empty and fall back to their
-- coarse groups in the app.

create type public.muscle_region as enum (
  'chest', 'upper_chest', 'front_delts', 'side_delts', 'rear_delts', 'triceps', 'biceps', 'forearms',
  'traps', 'lats', 'upper_back', 'lower_back', 'abs', 'obliques', 'glutes', 'quads', 'hamstrings',
  'calves', 'adductors', 'abductors'
);

alter table public.exercises
  add column primary_regions public.muscle_region[] not null default '{}',
  add column secondary_regions public.muscle_region[] not null default '{}';

-- ─── Region data for every built-in exercise ────────────────────────────────
-- name: [primary regions, secondary regions]. Cardio is intentionally left empty (no diagram).
-- Unknown names abort; any non-cardio built-in left without a primary region aborts too.
do $$
declare
  spec jsonb := $json$
{
  "Barbell Bench Press": [["chest"], ["front_delts", "triceps"]],
  "Cable Crossover": [["chest"], ["front_delts"]],
  "Chest Dip": [["chest"], ["triceps", "front_delts"]],
  "Decline Barbell Bench Press": [["chest"], ["triceps", "front_delts"]],
  "Decline Push-Up": [["upper_chest"], ["chest", "front_delts", "triceps"]],
  "Dumbbell Bench Press": [["chest"], ["front_delts", "triceps"]],
  "Dumbbell Fly": [["chest"], ["front_delts"]],
  "Dumbbell Pullover": [["chest", "lats"], ["triceps"]],
  "Incline Barbell Bench Press": [["upper_chest"], ["front_delts", "triceps"]],
  "Incline Dumbbell Fly": [["upper_chest"], ["front_delts"]],
  "Incline Dumbbell Press": [["upper_chest"], ["front_delts", "triceps"]],
  "Incline Push-Up": [["chest"], ["triceps", "front_delts"]],
  "Low-to-High Cable Fly": [["upper_chest"], ["front_delts"]],
  "Machine Chest Press": [["chest"], ["front_delts", "triceps"]],
  "Pec Deck": [["chest"], ["front_delts"]],
  "Push-Up": [["chest"], ["front_delts", "triceps", "abs"]],
  "Smith Machine Bench Press": [["chest"], ["front_delts", "triceps"]],

  "Back Extension": [["lower_back"], ["glutes", "hamstrings"]],
  "Barbell Row": [["upper_back", "lats"], ["rear_delts", "biceps", "lower_back", "forearms"]],
  "Barbell Shrug": [["traps"], ["forearms"]],
  "Chest-Supported Dumbbell Row": [["upper_back", "lats"], ["rear_delts", "biceps"]],
  "Chin-Up": [["lats"], ["biceps", "upper_back"]],
  "Close-Grip Lat Pulldown": [["lats"], ["biceps", "upper_back"]],
  "Deadlift": [["glutes", "hamstrings", "lower_back"], ["quads", "traps", "lats", "forearms"]],
  "Dumbbell Shrug": [["traps"], ["forearms"]],
  "Inverted Row": [["upper_back", "lats"], ["rear_delts", "biceps"]],
  "Lat Pulldown": [["lats"], ["biceps", "upper_back"]],
  "Machine Row": [["upper_back", "lats"], ["rear_delts", "biceps"]],
  "One-Arm Dumbbell Row": [["lats", "upper_back"], ["rear_delts", "biceps"]],
  "Pendlay Row": [["upper_back", "lats"], ["rear_delts", "biceps", "lower_back"]],
  "Pull-Up": [["lats"], ["biceps", "upper_back", "forearms"]],
  "Rack Pull": [["lower_back", "traps", "glutes"], ["hamstrings", "upper_back", "forearms"]],
  "Seated Cable Row": [["upper_back", "lats"], ["rear_delts", "biceps"]],
  "Straight-Arm Pulldown": [["lats"], []],
  "T-Bar Row": [["upper_back", "lats"], ["rear_delts", "biceps", "lower_back"]],
  "Weighted Pull-Up": [["lats"], ["biceps", "upper_back", "forearms"]],

  "Arnold Press": [["front_delts"], ["side_delts", "triceps"]],
  "Cable Lateral Raise": [["side_delts"], []],
  "Dumbbell Front Raise": [["front_delts"], ["upper_chest"]],
  "Dumbbell Lateral Raise": [["side_delts"], []],
  "Face Pull": [["rear_delts"], ["upper_back", "traps"]],
  "Landmine Press": [["front_delts"], ["upper_chest", "triceps"]],
  "Machine Shoulder Press": [["front_delts"], ["side_delts", "triceps"]],
  "Overhead Press": [["front_delts"], ["side_delts", "triceps", "abs"]],
  "Push Press": [["front_delts"], ["side_delts", "triceps", "quads"]],
  "Rear Delt Fly": [["rear_delts"], ["upper_back"]],
  "Reverse Pec Deck": [["rear_delts"], ["upper_back"]],
  "Seated Dumbbell Shoulder Press": [["front_delts"], ["side_delts", "triceps"]],
  "Upright Row": [["side_delts", "traps"], ["front_delts", "biceps"]],

  "Barbell Curl": [["biceps"], ["forearms"]],
  "Cable Curl": [["biceps"], ["forearms"]],
  "Concentration Curl": [["biceps"], []],
  "Dumbbell Curl": [["biceps"], ["forearms"]],
  "EZ-Bar Curl": [["biceps"], ["forearms"]],
  "Hammer Curl": [["biceps"], ["forearms"]],
  "Incline Dumbbell Curl": [["biceps"], []],
  "Machine Preacher Curl": [["biceps"], []],
  "Preacher Curl": [["biceps"], []],

  "Bench Dip": [["triceps"], ["front_delts", "chest"]],
  "Close-Grip Bench Press": [["triceps"], ["chest", "front_delts"]],
  "Diamond Push-Up": [["triceps"], ["chest", "front_delts"]],
  "Dumbbell Overhead Triceps Extension": [["triceps"], []],
  "Overhead Cable Triceps Extension": [["triceps"], []],
  "Rope Pushdown": [["triceps"], []],
  "Skull Crusher": [["triceps"], []],
  "Triceps Dip": [["triceps"], ["chest", "front_delts"]],
  "Triceps Kickback": [["triceps"], []],
  "Triceps Pushdown": [["triceps"], []],

  "Dead Hang": [["forearms"], ["lats"]],
  "Farmer's Carry": [["forearms", "traps"], ["abs", "obliques", "upper_back"]],
  "Reverse Curl": [["forearms"], ["biceps"]],
  "Reverse Wrist Curl": [["forearms"], []],
  "Wrist Curl": [["forearms"], []],

  "Back Squat": [["quads", "glutes"], ["adductors", "hamstrings", "lower_back"]],
  "Bodyweight Squat": [["quads"], ["glutes"]],
  "Bulgarian Split Squat": [["quads", "glutes"], ["adductors", "hamstrings"]],
  "Front Squat": [["quads"], ["glutes", "abs", "upper_back"]],
  "Goblet Squat": [["quads"], ["glutes", "adductors", "abs"]],
  "Hack Squat": [["quads"], ["glutes"]],
  "Jump Squat": [["quads"], ["glutes", "calves"]],
  "Leg Extension": [["quads"], []],
  "Leg Press": [["quads"], ["glutes", "adductors"]],
  "Reverse Lunge": [["quads", "glutes"], ["adductors"]],
  "Smith Machine Squat": [["quads"], ["glutes"]],
  "Step-Up": [["quads"], ["glutes"]],
  "Walking Lunge": [["quads"], ["glutes", "adductors"]],
  "Wall Sit": [["quads"], ["glutes"]],

  "Dumbbell Romanian Deadlift": [["hamstrings"], ["glutes", "lower_back"]],
  "Good Morning": [["hamstrings"], ["glutes", "lower_back"]],
  "Lying Leg Curl": [["hamstrings"], ["calves"]],
  "Nordic Hamstring Curl": [["hamstrings"], []],
  "Romanian Deadlift": [["hamstrings"], ["glutes", "lower_back"]],
  "Seated Leg Curl": [["hamstrings"], []],
  "Single-Leg Romanian Deadlift": [["hamstrings"], ["glutes", "abductors"]],
  "Stiff-Leg Deadlift": [["hamstrings"], ["glutes", "lower_back"]],

  "Barbell Hip Thrust": [["glutes"], ["hamstrings"]],
  "Cable Glute Kickback": [["glutes"], ["hamstrings"]],
  "Cable Pull-Through": [["glutes"], ["hamstrings"]],
  "Glute Bridge": [["glutes"], ["hamstrings"]],
  "Hip Abduction Machine": [["abductors"], ["glutes"]],
  "Kettlebell Swing": [["glutes", "hamstrings"], ["lower_back", "abs"]],
  "Sumo Deadlift": [["glutes", "quads", "adductors"], ["hamstrings", "lower_back", "traps", "forearms"]],

  "Leg Press Calf Raise": [["calves"], []],
  "Seated Calf Raise": [["calves"], []],
  "Single-Leg Calf Raise": [["calves"], []],
  "Standing Calf Raise": [["calves"], []],

  "Ab Wheel Rollout": [["abs"], ["obliques", "lats"]],
  "Bicycle Crunch": [["abs", "obliques"], []],
  "Bird Dog": [["lower_back"], ["abs", "glutes"]],
  "Cable Crunch": [["abs"], ["obliques"]],
  "Crunch": [["abs"], []],
  "Dead Bug": [["abs"], ["obliques"]],
  "Decline Sit-Up": [["abs"], ["obliques"]],
  "Hanging Knee Raise": [["abs"], ["obliques", "forearms"]],
  "Hanging Leg Raise": [["abs"], ["obliques", "forearms"]],
  "Hollow Hold": [["abs"], []],
  "Lying Leg Raise": [["abs"], []],
  "Mountain Climber": [["abs"], ["front_delts", "quads"]],
  "Pallof Press": [["obliques"], ["abs"]],
  "Plank": [["abs"], ["obliques", "front_delts"]],
  "Russian Twist": [["obliques"], ["abs"]],
  "Side Plank": [["obliques"], ["abs", "abductors"]],
  "Sit-Up": [["abs"], []],

  "Barbell Thruster": [["quads", "front_delts"], ["glutes", "triceps"]],
  "Battle Ropes": [["front_delts"], ["abs", "forearms"]],
  "Burpee": [["chest", "quads"], ["front_delts", "triceps", "abs"]],
  "Dumbbell Snatch": [["glutes", "hamstrings"], ["traps", "front_delts", "quads"]],
  "Hang Clean": [["hamstrings", "glutes", "traps"], ["quads", "upper_back", "forearms"]],
  "Power Clean": [["glutes", "hamstrings", "quads", "traps"], ["upper_back", "forearms"]],
  "Sled Push": [["quads", "glutes"], ["calves", "hamstrings"]],
  "Turkish Get-Up": [["front_delts", "obliques"], ["abs", "glutes", "triceps"]]
}
  $json$;
  k text; v jsonb; missing text;
begin
  for k, v in select * from jsonb_each(spec) loop
    update public.exercises
    set primary_regions = array(select jsonb_array_elements_text(v -> 0))::public.muscle_region[],
        secondary_regions = array(select jsonb_array_elements_text(v -> 1))::public.muscle_region[]
    where owner_id is null and name = k;
    if not found then raise exception 'Muscle regions: unknown built-in exercise "%"', k; end if;
  end loop;

  select string_agg(name, ', ') into missing
  from public.exercises
  where owner_id is null and primary_muscle <> 'cardio' and cardinality(primary_regions) = 0;
  if missing is not null then raise exception 'Muscle regions missing for: %', missing; end if;
end $$;

-- ─── Classic 4-Day Split ────────────────────────────────────────────────────
-- Same loader as the programs v2 migration. Exercises are [name, sets, reps_min, reps_max, rest_seconds, notes?].
do $$
declare
  p jsonb := $json$
{
  "slug": "classic-four-day-split",
  "name": "Classic 4-Day Split",
  "tagline": "Build strength. Build your physique.",
  "summary": "Four classic body-part pairings: chest and triceps, back and biceps, shoulders and abs, legs and calves.",
  "description": "Each session pairs a big muscle group with a smaller one that it already helps, so every muscle gets focused, high-quality work once a week with plenty of recovery before it is trained again. Heavy compound lifts open each day; machines, cables and dumbbells fill in the rest. Hamstrings get direct work on leg day and glutes are trained through squats, Romanian deadlifts and leg presses.",
  "goal": "hybrid", "level": "intermediate", "weeks": 12, "split": "Body-part split",
  "featured": true,
  "equipment_note": "Full gym with barbells, dumbbells, cables and machines",
  "progression": "Double progression: pick a weight you can lift for the bottom of the rep range with one or two reps left in the tank. Add reps each session; once every working set reaches the top of the range with good form, add the smallest weight step and work back up. If a lift stalls for three sessions in a row, drop about 10% and build back up. Every 6 to 8 weeks, take an easier week with half the sets.",
  "recovery": "Suggested week: Monday chest and triceps, Tuesday back and biceps, Wednesday rest, Thursday shoulders and abs, Friday legs and calves, then rest or light cardio at the weekend. Any four days work: Gymly simply moves you to the next session each time you train. Keep two rest days around legs if you can.",
  "days": [
    { "name": "Chest + Triceps", "focus": "Pressing strength, chest and triceps", "exercises": [
      ["Barbell Bench Press", 3, 6, 8, 150], ["Incline Dumbbell Press", 3, 8, 12, 120], ["Machine Chest Press", 2, 10, 12, 90],
      ["Cable Crossover", 2, 12, 15, 60], ["Rope Pushdown", 3, 10, 12, 75], ["Overhead Cable Triceps Extension", 3, 10, 15, 75] ] },
    { "name": "Back + Biceps", "focus": "Width, thickness and traps, then biceps", "exercises": [
      ["Lat Pulldown", 3, 8, 12, 120], ["Barbell Row", 3, 8, 10, 120], ["Seated Cable Row", 3, 10, 12, 90],
      ["One-Arm Dumbbell Row", 2, 10, 12, 75], ["Dumbbell Shrug", 3, 10, 15, 60], ["EZ-Bar Curl", 3, 8, 12, 75], ["Hammer Curl", 3, 10, 12, 60] ] },
    { "name": "Shoulders + Abs", "focus": "All three delt heads, then core", "exercises": [
      ["Seated Dumbbell Shoulder Press", 3, 8, 10, 120], ["Dumbbell Lateral Raise", 3, 12, 15, 60], ["Cable Lateral Raise", 2, 12, 15, 60],
      ["Reverse Pec Deck", 3, 12, 15, 60], ["Cable Crunch", 3, 12, 15, 60], ["Hanging Knee Raise", 3, 10, 15, 60], ["Plank", 2, 30, 60, 45] ] },
    { "name": "Legs + Calves", "focus": "Squat-led quads, hamstrings, glutes and calves", "exercises": [
      ["Back Squat", 3, 6, 10, 180], ["Romanian Deadlift", 3, 8, 10, 150], ["Leg Press", 3, 10, 12, 120],
      ["Leg Extension", 3, 12, 15, 75], ["Seated Leg Curl", 3, 10, 15, 75], ["Standing Calf Raise", 3, 12, 20, 60], ["Seated Calf Raise", 2, 12, 20, 60] ] }
  ]
}
  $json$;
  d jsonb; x jsonb;
  v_program uuid; v_day uuid; v_ex uuid;
  v_day_pos smallint := 0; v_ex_pos smallint;
begin
  if exists (select 1 from public.programs where slug = p ->> 'slug') then return; end if;

  insert into public.programs (
    slug, name, summary, description, goal, level, days_per_week, weeks, equipment_note,
    split, featured, tagline, warmup, progression, recovery
  ) values (
    p ->> 'slug', p ->> 'name', p ->> 'summary', p ->> 'description',
    (p ->> 'goal')::public.training_goal, (p ->> 'level')::public.experience_level,
    jsonb_array_length(p -> 'days'), (p ->> 'weeks')::smallint, p ->> 'equipment_note',
    p ->> 'split', (p ->> 'featured')::boolean, p ->> 'tagline',
    'Five minutes of easy cardio, then two or three lighter ramp-up sets of the first exercise (roughly 50%, 70% and 85% of your working weight). Add one ramp-up set for the first exercise of each new muscle group.',
    p ->> 'progression', p ->> 'recovery'
  ) returning id into v_program;

  for d in select * from jsonb_array_elements(p -> 'days') loop
    insert into public.program_days (program_id, position, name, focus)
    values (v_program, v_day_pos, d ->> 'name', d ->> 'focus') returning id into v_day;
    v_day_pos := v_day_pos + 1;

    v_ex_pos := 0;
    for x in select * from jsonb_array_elements(d -> 'exercises') loop
      select id into v_ex from public.exercises where owner_id is null and name = x ->> 0;
      if v_ex is null then raise exception 'Program "%": unknown exercise "%"', p ->> 'name', x ->> 0; end if;
      insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps_min, reps_max, rest_seconds, notes)
      values (v_day, v_ex, v_ex_pos, (x ->> 1)::smallint, (x ->> 2)::smallint, (x ->> 3)::smallint, (x ->> 4)::integer, x ->> 5);
      v_ex_pos := v_ex_pos + 1;
    end loop;
  end loop;
end $$;
