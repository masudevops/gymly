@AGENTS.md

# Gymly

Premium workout tracker. One Expo codebase: web first (single-page app on Vercel), then iOS/Android via EAS. Started from scratch Nov 2026; the old Next.js/Prisma scaffold was deleted. Free for now (design the data model so a premium tier can be added later).

**v1 scope:** workout logging (exercise library, sets/reps/weight, templates, rest timer, history), progress & stats (PRs via estimated 1RM, charts, body weight, streaks), programs (multi-week plans). Nutrition, AI coach, social and store releases are roadmap items.

## Stack
- Expo SDK 58, Expo Router (routes in `src/app/`), React 19, RN 0.88, TypeScript 6. **AGENTS.md applies: check the SDK 58 docs, don't trust memory for Expo APIs.** Install packages with `npx expo install`.
- NativeWind 4 + Tailwind **3.4** (not v4; NativeWind 4 doesn't support it). Colors/fonts in `src/theme/tokens.js`, used by both classes and JS.
- Supabase (local via `npx supabase`, needs Colima running). TanStack Query; active workout persisted on device.
- Tests: Jest (`jest-expo`) for logic; Playwright E2E in `e2e/` (`npm run e2e`, local Supabase; helpers for sign-up, SQL seeding via `docker exec supabase_db_gymly`, Mailpit emails). CI: `check` (typecheck, lint, unit, web build) + `e2e` (Supabase on the runner, static build served as SPA). Add an E2E test for every user-facing flow you change.

## Commands
- `npm run web` | `npm run typecheck` | `npm run lint` | `npm test` | `npx expo export --platform web`
- `npx supabase start | status | migration new <name>`. **Ask first:** `supabase db reset`, `db push`, `link`.

## Architecture (Phase 1)
- Auth gating via `Stack.Protected` in `src/app/_layout.tsx`: signed out → `/welcome` (public landing, `features/landing/`) → sign-in/up; no `onboarded_at` → onboarding; else app.
- Active workout = pure model (`features/workout/model.ts`, unit-tested) + zustand store persisted to AsyncStorage. Finish moves it to `pendingSaves`; `usePendingSaveSync` pushes via the `save_workout` RPC (idempotent on the client-generated workout id), so offline workouts are never lost or duplicated.
- Editing a saved workout: `/history/[id]/edit` uses `fromSavedWorkout`/`toUpdatePayload` and the `update_workout` RPC (replaces exercises/sets, keeps date and program link).
- DB functions: `save_workout`, `update_workout`, `save_template`, `last_sets_for_exercises` (security invoker, RLS applies), `delete_account` (security definer). Regenerate types after schema changes: `npx supabase gen types typescript --local > src/lib/database.types.ts`.
- Env: `EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` (Claude can't read/write `.env.local`; the user fills it). On Vercel, `scripts/build-web.js` maps the Supabase integration's public vars onto these names and refuses secret keys.

## Stats (Phase 2)
- Stats are computed in Postgres (`exercise_history`, `personal_records`, `workout_prs`, `weekly_muscle_sets`, `training_days`), all security invoker. Day/week grouping takes the client's IANA timezone (`lib/dates.ts userTimeZone()`); weeks start Monday.
- `public.e1rm()` must stay in sync with `estimateOneRepMax` in `lib/fitness.ts` (Epley, 1–12 reps).
- All stats queries use `['stats', ...]` keys; saving/deleting a workout invalidates `['stats']`.
- Charts: `components/charts.tsx` (react-native-svg). Keep SVG ids unique (`useId`) because web ids are global.
- React Compiler lint: no `Date.now()`/`new Date()` reads in render bodies that must stay pure; capture once (e.g. `useState(() => Date.now())`).

## Programs (Phase 3)
- Built-in programs + their days/exercises live in migration `..._builtin_programs.sql` (JSON spec; idempotent on slug; unknown exercise names abort). Reference data goes in migrations, not `seed.sql` (seed only runs locally).
- Progress is session-based: `active_program()` derives next day = sessions_done % days_per_week. One active enrollment per user (partial unique index); `start_program` abandons the current one.
- Program sessions are normal workouts with `enrollment_id`/`program_day_id`; `save_workout` only links to the caller's own active enrollment and completes it after the final session.
- Programs tab: My programs, Featured (`featured = true`), then a days/week + level picker (`features/programs/recommend.ts`: default = onboarding `training_days`/`experience`). Every days × level combination (3–6 × 3) should keep at least one listed plan.
- Programs v2 (`..._programs_v2.sql`): metadata columns (`split`, `tagline`, `warmup`, `progression`, `recovery`). **Never change a built-in's structure in place**: add a new slug and set the old one `listed = false` so enrolled users keep their plan. Metadata-only updates are fine.
- Session length, weekly direct sets per muscle and equipment are computed client-side from program data (`features/programs/model.ts`), not stored.
- Personal programs: `owner_id = user`, created/edited only through `save_program(payload)` (renumbers day positions 0..n-1 and sets `days_per_week`, which `active_program()` depends on). Customize = editor pre-filled from a built-in with `source_program_id`; nothing is written until Save, and copies are deep, so built-in changes never reach them. Users can't set `slug`/`featured` (check constraint). Deleting a program cascades its enrollments; workouts keep history.
- Featured "Golden Era Split" is an Arnold-style split: no photos, no third-party source links or attributions in the app, his name not used as a title, and a no-affiliation line in the description.
- Muscle map (`components/muscle-map.tsx`, artwork in `muscle-map-paths.ts`: original, left half mirrored on a 200×400 grid). 20 `muscle_region`s stored on built-in exercises (`primary_regions`/`secondary_regions`, set in `..._muscle_regions_classic_split.sql`; cardio stays empty = no map). Custom exercises fall back to coarse groups (`features/exercises/muscles.ts`). New built-in exercises must get regions too (the migration pattern aborts if a non-cardio built-in has none). Coarse `primary_muscle` still drives filters and weekly volume. Program map: primary at ≥4 direct sets/week; session/history maps: any direct set. Always render the text list with the map (not color alone).
- Progress muscle heatmap: `weekly_exercise_sets(p_weeks, p_tz)` returns per-exercise working sets with muscle data; the app maps to regions (`regionVolume`: primary 1, secondary 0.5) and shades with `heatTier` (<3, 3–6, 6–10, 10+). `MuscleHeatmap` reuses the muscle map artwork.
- Featured programs also appear in the days-per-week list; Recommended tie-breaks same-level plans by goal (exact, then hybrid as a half match for strength/muscle), then non-featured first (featured already has its own row), then list order.
- Supersets: session-only (`WorkoutExercise.supersetId`, not saved to history). Consecutive exercises with the same id form a group (`supersetLayout` labels A, B…); the rest timer starts only after the last exercise of a round. Program notes "Superset with …" auto-link to the next exercise (not "Optional: …").
- Workout tools (`ExerciseTools` in `features/workout/components.tsx`): Swap (`/exercises/swap?key=`; `suggestSwaps` ranks program "Alt:" names, then region overlap / main muscle / equipment, filtered by `equipment_access`; done sets stay with the original, the rest move to the replacement), Plates (`lib/plates.ts`, barbell only, 20 kg / 45 lb bar), Warm-up (`lib/warmup.ts`, bar + 50/70/85%). `WorkoutExercise.equipment`/`alternatives` come from seeds and the picker.
- Start any workout via `useBeginWorkout()` (handles the "discard in-progress workout?" confirm).
- Progression hints (`features/workout/overload.ts`, pure + tested): program-session exercises carry `progression` (rep range + equipment) from `programDaySeed`; `useRecentSessions` reads the last 3 sessions via `recent_sets_for_exercises`. Double progression (all top sets at `repsMax` → +2.5 kg plates / +2 kg dumbbells & kettlebells / +5 lb, reps back to `repsMin`), else one more rep; deload ~10% only after 3 straight misses at the same weight. Hints never change weights by themselves: tapping fills unticked working sets. Off via `profiles.progression_hints`. Templates have no rep range, so no hints there.

## Fitness profile & goals
- Optional body details on `profiles` (`birth_year`, `sex` incl. `unspecified`, `height_cm`, `activity_level`, `target_weight_kg`, `goal_start_weight_kg`/`goal_set_on` snapshot). Current weight = latest `body_measurements` row (no weight column on profiles). Goal is the shared `training_goal` enum (+ `fat_loss`, `recomposition`), also used for program recommendations (`PARTIAL_FIT` in `recommend.ts`).
- All estimates (BMI, Mifflin-St Jeor BMR, TDEE, calorie/macro targets, timelines, milestones) are pure functions in `lib/body.ts` (tested), assembled by `features/fitness/model.ts`; nothing derived is stored. Under-18s: no BMI category, no calorie targets. Deficits/surpluses are capped and never below BMR; never derive an "ideal weight" from BMI.
- Phase 2: `body_measurements.waist_cm` (row may hold weight, waist or both; `useSaveMeasurement` always writes the full row as the form shows it, and an empty row is deleted). `/body-weight` is "Body measurements" (Today/Yesterday, tap an entry to edit). Trends in `lib/body-trends.ts`. Progress → `BodyProgressCard`. `profiles.equipment_access` / `session_minutes` feed `recommendedProgramId` (equipment fit ranks first; reasons via `recommendationReasons`).
- Phase 3: check-ins (`lib/adaptive.ts`) fit a trend line through ~4 weeks of weigh-ins (needs ≥21 days and ≥6 entries) and suggest ±150 kcal toward the goal's weekly band; the user taps Apply, which sets `profiles.calorie_adjustment` (±500 cap; `calorieTarget` still keeps 75–120% of maintenance and ≥ BMR) and `calorie_adjusted_on` (no new suggestion for 14 days). Sample day (`lib/meals.ts`) is a flexible 25/30/15/30 split with omnivore/vegetarian/vegan ideas, not a meal plan. Insights are deterministic (recomp signal, consistency, stale logging). No food database or tracking.
- Naming: the dashboard (`/fitness`) and Profile card are **My Fitness Goals**; the editor (`/settings/body-profile`, route unchanged) is **Edit My Fitness Goals**.
- Target recommendation (`lib/target.ts`, tested): per-goal rules using BMI plus waist-to-height ratio and experience (muscular lifters with BMI 25–30 get gentler targets and a caveat). Never below BMI 20, gains capped at BMI 27, adults only. Lose weight 3/5/7% milestones; recomposition maintain (≈4% loss only at BMI ≥27); muscle +0.1–0.25 kg/wk × 12 wk or maintenance at BMI ≥27; maintain → current weight; strength/endurance → performance, no target. Card actions: accept (sets target + start snapshot), customize (editor), continue without (`profiles.target_declined_on`). A changed recommendation is offered (`suggestsUpdate`), never applied silently.
- UI: optional last onboarding step (Skip), Profile → Fitness card + rows, `/fitness` dashboard, `/settings/body-profile` editor (see naming above). Projections are dashed and labelled; recorded progress is solid. Update the Privacy Policy when collecting new body data.

## Workout reminders (Web Push)
- `public/sw.js` (no caching) shows pushes; `features/reminders/push.ts` registers it and subscribes with `VAPID_PUBLIC_KEY` (`lib/site.ts`, public). iOS needs the PWA installed (Home Screen). Settings: `/settings/reminders`, `profiles.reminders_enabled/reminder_days (ISO 1–7)/reminder_time (04:00–23:00)/time_zone/last_reminded_on`; one `push_subscriptions` row per device (owner RLS).
- Sending: Edge Function `supabase/functions/send-reminders` (Deno; excluded from tsc/eslint; `verify_jwt: false` in config.jsonc, it authenticates itself). pg_cron job `send-workout-reminders` (every 10 min) posts `{action:"send"}` with `x-cron-secret` from Vault (`reminders_cron_secret`, generated in the migration, never handled by hand). The job is (re)created by `{action:"ensure"}` (user JWT), which the app calls when reminders are turned on, using the function's own `SUPABASE_URL`. `due_reminders()` = chosen day + within 30 min after the time + not reminded today + no workout today; 404/410 subscriptions are deleted. Service-role-only SQL functions.
- Secrets `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_SUBJECT` are Supabase function secrets (names in `.env.example`). Deploy: `npx supabase functions deploy send-reminders`.

## Landing & motivation
- `/welcome` is the first screen of the signed-out group; signed-out `/`, sign-out and account deletion land there. Previews in `features/landing/previews.tsx` are recreations from tokens with example data, not screenshots. Only advertise features that exist.
- Brand mark in JS: `components/brand-mark.tsx` (keep in sync with `assets/brand/gymly-mark.svg`). SEO/OG tags live in `public/index.html` (single-page output, so they're static); `public/og-image.png` is the 1200×630 share card (logo + wordmark only, no screenshots or text beyond the name). `og:title` stays brand-free (brand is `og:site_name`). PWA icons: `icon-*` = rounded tile (purpose any), `maskable-*` = full-bleed. Sharing: the tab headers (`TabTitle`) and Profile's Share row use `features/share/share-gymly.tsx`, which shares the homepage URL, never the current route. Browsers' own Share buttons (Safari, Chrome on iOS) attach a snapshot of the visible screen as the preview; no page-level tag can stop that, so the in-app button is the safe path.
- Daily quotes: `features/motivation/quotes.ts` (original lines per context, rotate at local midnight, unit-tested) rendered by `<DailyQuote context>`. Keep them short and unattributed; never during an active workout.

## Profile & account
- Avatars: private `avatars` bucket, path `{user_id}/{uuid}.ext` (RLS on `storage.objects` by first folder), shown via signed URLs (`useAvatarUrl`). `profiles.avatar_path` must start with the user's id.
- Stats header uses `profile_summary(tz)` (security invoker, under `['stats']`).
- Account deletion lives in `/settings/account` (type DELETE + confirm). `deleteAccount()` empties the user's avatar folder first because Storage doesn't cascade from `auth.users`.
- Export (CSV of every set) is web only; native needs `expo-file-system` + `expo-sharing`.

## Deploy & ops
- Hosted DB is linked (`supabase/.temp`). This CLI version targets **local** by default: use `--remote` (`db push --remote --dry-run` first; `db query --remote --read-only` for checks). Never print keys from `supabase status`/`projects api-keys`.
- The CLI may assume agent mode (JSON output, no prompts); the user can pass `--agent no` in their own terminal.
- Vercel env comes from the Supabase integration (Production only). A failed production build keeps the last good deploy live.
- Domain: **https://mygymly.com** (registrar + DNS on Cloudflare, records must stay **DNS only**/grey cloud; `www` 308-redirects to the apex in Vercel's domain settings). `gymly-omega.vercel.app` still works. Supabase Auth Site URL is `https://mygymly.com`; keep `https://mygymly.com/**`, the vercel.app URLs, `http://localhost:8081/**` and `gymly://**` in Redirect URLs.
- No hardcoded site URL: auth redirects use `window.location.origin`; SEO tags in `public/index.html` use `%SITE_URL%`, filled by `scripts/seo.js` during `build-web.js` (`SITE_URL` → Vercel's `VERCEL_PROJECT_PRODUCTION_URL` → localhost). It also writes per-page shells (`dist/<page>/index.html`) for public pages, `sitemap.xml` and `robots.txt`; add new public pages to `PAGES` there.
- Legal: `/privacy` and `/terms` (`features/legal/content.ts`) are public in any auth state. Keep them accurate to real data handling and bump the effective date when they change. Contact is `SUPPORT_EMAIL` in `lib/site.ts` (support@mygymly.com via Cloudflare Email Routing). No operator name or governing-law clause by owner's choice.
- Icons are rendered from `assets/brand/gymly-mark.svg`; regenerate PNGs when the mark changes.

## Gotchas
- Don't run the dev server with `CI=1` (no file watching; you'll test stale code). Use `npx expo start --web`.
- Web: `<input>` has an intrinsic ~20ch width; inputs in flex rows need `min-w-0 basis-0`.
- The `workout` screen must not auto-redirect when there's no active workout: Finish clears it, and a redirect raced the navigation to the summary. Finish uses `router.dismissTo('/')` then `push` (so Back from the summary lands on the tabs).
- NativeWind needs `darkMode: 'class'` (set) or its web runtime throws.
- `Alert` is a no-op on web; use `lib/confirm.ts`.
- Accessibility state: use `aria-checked` / `aria-selected` props. React Native Web 0.21 ignores the old `accessibilityState`, so screen readers wouldn't announce selection.
- Web keeps previous stack screens mounted (hidden). In Playwright tests, target `input[...]:visible` or load the page directly.
- Every `Stack.Protected` group in `_layout.tsx` sets `redirectTo`. Without it, the fallback picks the first unguarded route by Expo Router's sort order (not declaration order), which sent signed-out users to `/sign-in` instead of `/welcome`.
- Expo Router typed routes (`.expo/types/router.d.ts`) only regenerate while the dev server runs; a new route fails `tsc` until you start it once.
- Reanimated's `Animated.View` ignores `className` unless registered with `cssInterop` (see `features/landing/landing.tsx`).
- Background dev servers die after their time limit; restart with a long timeout and check `curl localhost:8081` before browser tests.

## Conventions
- UI primitives in `src/components/ui.tsx` (Screen, AppText variants, Card, Button). Use tokens/classes, never raw hex in screens.
- Store weights in **kg**; convert with `src/lib/fitness.ts` at the UI edge.
- Every table gets RLS; built-in exercises/programs are readable by all, user rows only by their owner.
- Original design and content: don't copy Strong/Hevy/Pacer UI or named commercial programs.
- Big tap targets (min 52px buttons), dark-first, works one-handed mid-set.
- Repo is **public**: never commit `.env*` (only `.env.example`); only `EXPO_PUBLIC_*` publishable values in the app.

## Don't touch without asking
- `app.json` identifiers (bundle id `com.gymly.app`), Supabase migrations once applied, CI workflow, `vercel.json`.
