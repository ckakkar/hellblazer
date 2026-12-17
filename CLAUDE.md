# CLAUDE.md: Workout Tracker Build Spec

This began as the build spec for a production workout-tracking web app, and that build is done: the app is Fatty, live at hellblazer.vercel.app, with an iOS and Apple Watch app on top. The stack, non-negotiables, data model, design system and guardrails below are still the source of truth. Everything shipped since the first build (programs, strength levels, the native app, the Implant redesign) is described in `README.md`. Work in vertical slices (schema → types → data hooks → screen), and run typecheck + lint after each slice. Don't scaffold placeholder screens: everything works against real Supabase data.

## Stack (already initialized: do not re-scaffold)
- Next.js (App Router, TypeScript, `src/` dir): already created
- Supabase project: already created, connected via MCP
- Tailwind CSS
- Add: `@supabase/ssr`, `@supabase/supabase-js`, `recharts`, `date-fns`, `zod`, `lucide-react`, `class-variance-authority`, `clsx`, `tailwind-merge`

Use the Supabase MCP to run all migrations and RLS policies directly. Generate TypeScript types from the DB after the schema is live (`Supabase:generate_typescript_types`) and keep them in `src/lib/database.types.ts`. Regenerate whenever the schema changes.

## Non-negotiables
- **Auth: Google OAuth on the web; Google or Sign in with Apple in the iOS app** (App Store rule 4.8 requires Apple beside Google there). No email/password, no magic links. Use `@supabase/ssr` with the App Router server-client pattern (middleware for session refresh, server components read session server-side). Protect all `/app/*` routes; unauthenticated → redirect to `/`.
- **RLS on every table**, enforced. Every user-owned row carries `user_id uuid references auth.users`. Policies: a user can only CRUD their own rows. The exercise library is the one shared read-only table (see schema).
- **Multi-user from day one.** No hardcoded user assumptions. The app is for me but others will sign up.
- **No secrets in client code.** `NEXT_PUBLIC_SUPABASE_URL` and anon key only client-side; never expose the service role key.

---

## Data Model

Structure is **template-based with ad-hoc override**: users build reusable workout templates (e.g. a 5-day split), then each logged session can either instantiate a template or be freeform. Logging always writes to the same `set` grain regardless of source.

### `exercise` (shared library, read-only to users)
Seed this table: do not make users create base exercises. Owner-created custom exercises allowed via nullable `user_id`.
- `id uuid pk default gen_random_uuid()`
- `user_id uuid null references auth.users`, null = global/seeded; non-null = user's custom exercise
- `name text not null`
- `primary_muscle text not null`: enum-like (see muscle list below)
- `secondary_muscles text[] default '{}'`
- `mechanic text`: `'compound' | 'isolation'`
- `equipment text`: `'barbell'|'dumbbell'|'cable'|'machine'|'bodyweight'|'other'`
- `default_rep_range text`: e.g. `'3-5'`, `'8-12'`
- RLS: select where `user_id is null or user_id = auth.uid()`; insert/update/delete only where `user_id = auth.uid()`.

**Muscle enum (use a Postgres enum `muscle_group`):** `chest, back, side_delt, rear_delt, front_delt, biceps, triceps, quads, hamstrings, glutes, calves, abs, forearms, traps`.

### `workout_template`
- `id uuid pk`, `user_id uuid not null`, `name text not null`, `day_label text` (e.g. "Day 1: Upper"), `position int` (ordering within a user's split), `created_at timestamptz default now()`

### `template_exercise`
Ordered exercises within a template with prescribed sets/reps.
- `id uuid pk`, `user_id uuid not null`, `template_id uuid references workout_template on delete cascade`
- `exercise_id uuid references exercise`
- `position int`, `target_sets int`, `target_rep_range text`, `note text`

### `session`
One training session on one date.
- `id uuid pk`, `user_id uuid not null`
- `template_id uuid null references workout_template`, null = freeform
- `date date not null default current_date`
- `title text`: defaults from template day_label, editable
- `notes text`, `duration_min int null`
- `created_at timestamptz default now()`

### `session_exercise`
Exercises actually performed in a session (copied from template on instantiate, or added ad-hoc).
- `id uuid pk`, `user_id uuid not null`, `session_id uuid references session on delete cascade`
- `exercise_id uuid references exercise`
- `position int`, `note text`

### `set`
The atomic logged unit. This is where all analytics come from.
- `id uuid pk`, `user_id uuid not null`, `session_exercise_id uuid references session_exercise on delete cascade`
- `set_number int not null` (1-indexed within the exercise)
- `weight_kg numeric(6,2) not null`
- `reps int not null`
- `rpe numeric(3,1) null`: optional, allow 0-10 in 0.5 steps
- `is_warmup boolean default false`
- `is_completed boolean default true`
- `created_at timestamptz default now()`

### `bodyweight_log` (optional but include)
- `id uuid pk`, `user_id uuid not null`, `date date`, `weight_kg numeric(5,2)`

### Derived analytics: do NOT store, compute:
- **Est. 1RM (Epley):** `weight * (1 + reps/30)`, working sets only (`is_warmup = false`). Chart best-per-session over time per exercise.
- **Volume:** `sum(weight_kg * reps)` for working sets, aggregated per session, per exercise, and rolled up per `primary_muscle` (secondary muscles count at 0.5 weight toward their muscle's volume: implement this in the aggregation layer, documented).
- **Weekly sets per muscle:** count of working sets grouped by ISO week and primary muscle. Secondary muscles add 0.5 sets each. This is the weak-point tracking view.

Create Postgres **views or RPC functions** for the heavy aggregations (weekly sets per muscle, volume per muscle per week, 1RM progression per exercise) so the client fetches pre-aggregated data instead of pulling every set. Expose via `Supabase:execute_sql`/`apply_migration`. RLS must still apply: use security-invoker views or RPCs that filter on `auth.uid()`.

---

## Screens (App Router, all under `/app` route group, auth-gated)

1. **`/` (landing / login)**: dark hero, product name, single "Continue with Google" button. If already authed, redirect to `/dashboard`.
2. **`/dashboard`**. Top: this-week summary cards (sessions logged, total volume, est. weekly sets per weak-point muscle: back/biceps/triceps/side_delt highlighted). Below: **weekly-sets-per-muscle bar chart** (the flagship view) and a **volume trend** line chart. Recent sessions list.
3. **`/log`**: start a session. Pick a template (instantiates its exercises) or start freeform. Then a **fast set-logging interface**: per exercise, rows of set # / weight / reps / RPE, with a "+ set" that pre-fills the previous set's weight/reps (the single biggest UX win, copy-forward). Show last session's numbers for the same exercise inline as a target ("last: 60kg×5"). Big tap targets: this is used mid-workout, likely on mobile.
4. **`/history`**: reverse-chron session list, filterable by template/date. Click into a session → full detail, editable.
5. **`/progress`**: per-exercise deep dive: select an exercise → est. 1RM line chart + volume bars + a PR table (heaviest weight, best est. 1RM, best set volume). Muscle-level tab: volume-per-muscle-over-time and weekly-sets-per-muscle trend.
6. **`/templates`**: CRUD your split. Build a template, add exercises from the library (searchable), set target sets/reps/notes, order them. This is where the user's 5-day split lives.
7. **`/exercises`**: browse the seeded library, create custom exercises.
8. **`/settings`**: units (default kg, allow lb display toggle, store canonical kg always, convert at display), bodyweight log entry, sign out.

---

## Design System: Implant

The current look (v5, December 2026, Fatty 3): the app as the readout of an enhancement you wear. It measures the body, says what changed, and lights up when you level. Dark only, one ground, true black; strength levels lead. Everyday screens are machined and quiet; the effects are spent on a few moments.

### Tokens (`src/app/globals.css`, mapped into Tailwind's `@theme`)
```
--color-bg:         #000000   /* true black: merges with OLED and the status bar */
--color-surface:    #0a1013   /* panels (.cy-frame's fill) */
--color-surface-2:  #0f181c   /* one step up: pressed, sheets, steppers */
--color-surface-3:  #152227
--color-border:     #1b2b31   /* a frame's default edge */
--color-text:       #e3f0ee
--color-muted:      #7f989d
--color-accent:     rgb(var(--accent-rgb))   /* acid 240 232 0 by default; Profile re-skins it */
--color-accent-ink: the accent lifted toward white  /* small accent text */
--color-on-accent:  #050607   /* text on an accent fill */
--color-signal:     rgb(var(--signal-rgb))   /* cyan 46 230 255: the instrument */
--color-danger:     #ff3d5e
--color-warn:       #ff9a2e
--color-chart-1..4: signal, #79aab2, #3e6168, #22363c
--cut:              10px      /* the corner cut; set per element, e.g. [--cut:14px] */
```
The radius scale is machined (sm 1px to 3xl 6px): nothing is a pill. There is no light theme and no Appearance setting (the native window is always dark too, `Appearance.style`). Overlays use `bg-text/[x]` (never `white/`), materials use `--glass-bg`, `--sheet-bg`, `--sheet-solid`, `--scrim`.

### The HUD kit (globals.css, "Implant")
- `.cy-cut`: corners cut at 45° (top left, bottom right), `--cut` deep, for a fill (buttons, the dock's start). It clips everything outside it, `box-shadow` and a `.hb-hit` touch area included, so a small tappable control stays square (`rounded-[2px]`), not cut.
- `.cy-frame`: a cut panel with a 1px edge in `--frame` (the border by default; signal or accent for what it draws the eye to) over `--frame-fill` (surface by default, must be opaque). Hover and pressed tints set `--frame-fill`, never `bg-`.
- `.cy-brackets`: the four corner ticks of a targeting frame (the lift on the bar, the level readout).
- `.cy-label`: a readout label, mono, small, upper case, tracked. Only for what a label carries (LIVE, LIFT 3 OF 5, LEVEL 3/5, a stat's name), never as an eyebrow over every heading.
- `.cy-glow` (text) and `.cy-glow-box`: the light a live accent gives off. `.cy-grid`: the faint instrument grid, for a moment's ground.
- `.cy-dock`: the phone tab bar's frame. `.cy-glitch`: the one-shot record glitch (`data-text` holds the word).

### Rules
- **Two lights on black.** Acid (the accent) only for what's live: the workout in progress, starting one, a record, a level (the level track, a level gained). Signal (cyan) is the instrument: history, charts, rules under readouts, focus rings, done days, the page change's edges and meter. Everything else is text and muted. Every accent use goes through `--accent-rgb`, so the palettes (`src/lib/accents.ts`, mirrored in `ImplantAccent.swift`) keep working. Accent text below display size is `text-accent-ink`; dim text is `text-muted`, never a tint of it.
- **Type: words cut, numbers mono.** Chakra Petch carries every word; JetBrains Mono carries every figure: `.font-display` and `tnum` put the mono's digits in front of Chakra's letters (a unicode-range face), so a number always reads as a fixed-width readout. Upper case for what is a readout or a poster word (page titles, which stand on a tick-scale rule (`PageHeader`), section headings (`SectionLabel`: a signal marker, the name, a rule to its action), chart titles, the lift on the bar, the workout's title, page-level calls like LEVEL UP, button labels at md and up, the landing's headlines); sentence case for copy. A stat's name and a group's label are `.cy-label`. Units sit smaller and muted beside their figure.
- **Structure:** records (recent sessions, History, a session's sets, PRs, all lifts, the logger's done work) are ruled ledgers on the page with numbers in stable right-aligned columns. Panels (`.cy-frame`) are for things you operate or focus: forms, settings groups, the exercise on the bar, the program card, the set editor. Charts sit open under a rule (`ChartCard`). The rest timer is an instrument (a cut face with a tick scale). The primary button is bone; the `accent` variant is only for the one "start something" action. Buttons at md and up are cut.
- **Copy from the data, not slogans:** the logger's one line (`coachLine`, `src/lib/coach.ts`) says something only when the numbers do; Progress leads with the lift's change (`liftStory`); sets read as a lifter writes them (`notebookSets`).
- **Effects in moments, not everywhere:** a record glitches in (the New best banner, `.cy-glitch`, in the logger and the iPad's live view); a level gained decodes in on the finish screen (`DecryptText`) over the instrument grid; Home leads with what to do next (the program's next workout, naming its first lift and target, or `NextUp`: the workout under way, the last one to do again, a first start), the strength level a compact bracketed readout under it (`LevelHero compact`); the landing is a HUD poster: a field of flickering glyphs behind the levels (`GlyphField`, the one canvas, landing only), the climb up the five levels on a pinned stage with each name glitching in as its scene arrives, the app's own screens dealt as cut cards, and the bottom rung under "Start at the bottom." Don't scatter effects across the workhorse screens.
- **Motion:** transform, opacity and clip-path, 150-250ms ease-out, nothing looping on the app's screens, no always-on animation frames, no tap or cursor effects. Motion shows what happened. The effects play once (DecryptText's ticks stop, the glitch is a 0.5s keyframe). Every change of page is the shard (`src/components/nav/shard.ts`, `ShardLayer`), and the wait for a page is part of it, never a loader of its own: it starts the moment a navigation does (Next's `onRouterTransitionStart`, `src/instrumentation-client.ts`: links, pushes, back and forward), seven bands with signal edges slam across the content (cover, 175ms) as the old page jolts out under them and the destination's name decodes where the page's title will stand (where it came from above it; a link can name what it opens with `data-shard-title`); a page not in yet holds there, reading (a route's `loading.tsx` is `RouteHold`, which keeps it held and is the first paint of a cold load, by CSS); then the bands pull away top first (reveal, 335ms). A page that arrives with no start seen (an action's redirect) gets a short hold and the reveal. The layer sits under the nav chrome, so the dock, top bar and sidebar keep their taps, and the tab lights on the tap (`useNavDest`). Nothing under it can be reached while any of it is drawn: each band takes the taps on what it still covers as it pulls away, and the layout's `<main>` (the page and the workout banner) is inert until the reveal ends; a screen reader hears "Loading Programs" from a status line outside it. Moving between entries of a reader (History on a desktop: `READERS`, `readerRoot` in `shard.ts`) plays no shard: only the reader dims, holds with its own meter if the entry isn't in yet, and wipes in, while the index stays live; `PageTransition` keys a reader's pages as one. Going back to the page on screen gives it back at once, and a page left behind by a later tap never reveals. The hold's meter is the only repeating animation, and only while a page loads. A query-only change (Progress's tabs) isn't a change of page. No route `<ViewTransition>`: a view transition stops the chrome being hit-tested. A swipe back the system animated plays nothing on top. Never two pages at once. Respect `prefers-reduced-motion`: every effect falls back to its final state. Recharts' own animations stay off; charts draw in once in CSS (`.hb-chart-draw`). The one layout animation is a disclosure opening by its height (`Collapse`). The landing is the one place motion follows the scroll: native CSS scroll and view timelines (the React Bits kit in `src/components/reactbits/`), never a scroll listener, gated on `@supports (animation-timeline: view())` and on motion not being reduced, with the final state as the base styles. `GlyphField` ticks only while it's on screen and the tab is visible.
- **Charts (recharts):** history in signal (lines, bars, the heatmap's and donut's one-hue ramps; a day off stays neutral), a record in acid, faint gridlines, no legend for a single series, tooltips on `surface-2`.
- **Mobile first, Pro Max primary:** design for 430-440pt; 375pt (SE) and 320pt must not break. `/log` is the mid-workout screen: thumb-reachable, big targets, minimal chrome.
- **Desktop (`lg`, 1024+) is its own composition, not the phone column stretched.** Content runs to 80rem. Headline figures leave their boxes for the page at scoreboard size. A page with a detail and a list that picks it sets them side by side (Progress, Log, Programs). History is an index beside a reader: the list is the History layout's (`history-index.tsx`), so it stays mounted and keeps its scroll while entries open beside it; on a phone the entry replaces the index and Back returns to the same row. Every desktop rule sits behind `lg:`, so phones never change for desktop work. An iPad gets the same compositions: landscape is `lg`, portrait (744-1032pt) the sidebar from `md`; fixed chrome pads by `env(safe-area-inset-*)` at every width.
- **The images speak the same language:** the share cards and the link preview (`src/app/api/share/`, `opengraph-image.tsx`, `src/lib/share-card-style.tsx`) are Satori renders with static TTFs (`assets/fonts`): cut panels drawn with SVG corner pieces (Satori can't take `calc()` in a clip-path) and skewed level segments. The widgets and the watch use the same palette (`Brand.swift`) and draw the mark (`FattyMark`).

### Component conventions
- Hand-built primitives in `src/components/ui` (`Button`, `Card`, `Input`, `NumberStepper`, `Select`, `Sheet`, `PageHeader`, `ChartCard`, `Tape`, `SettingsGroup`, and so on) with `cva` variants, styled with the HUD kit (`.cy-frame`, `.cy-cut`, `.cy-label`) rather than one-off borders and radii. No heavy component library. A link that looks like a button is a `Link` with `buttonVariants`, never a `<Button>` inside a `<Link>` (invalid nesting, two tab stops).
- Client components call server actions through `useAction` (`src/lib/use-action.ts`), not a bare `useTransition`: a failed action (usually no signal) shows a notice saying what didn't happen, instead of the route's error screen replacing a page that loaded fine. Next sends server actions one at a time per page, so nothing frequent or background goes through one: the logger's set saves, deletes, "done with this one" and its reads of other devices' changes go straight to the database (`src/lib/logger-sync.ts`: in order per row, a 12s timeout, retried by themselves). Starting, repeating and finishing a workout are sent once more when their request died at once (`sendAgainIfDropped`, `action-retry.ts`); only wrap an action that does the same thing sent twice, never one that adds or moves a row. The tab bar's links don't prefetch: `useWarmTabs` warms one tab per tick, never on the logger, so a save never sets off every page at once. Anything that ticks (a clock) is its own small component, never state at the top of a big page, and starts from the render's own clock (`useNow`), so the server's HTML already shows the time. What only the app or the server knows is handed down from the layout (`useInApp`, `useIPadApp`, `useLiveSession`), so the first paint is already right, never patched after hydration. Moving between pages doesn't read the layout again, and the logger's saves never reach it, so the logger reports its own count of the workout's sets (`useReportLiveSets`) for the sidebar and the resume banner.
- Shared interaction primitives: `Segmented` (the thumb glides; every segmented control uses it), `Collapse` (every disclosure), `useListGlide` (a list whose order changes glides its rows, FLIP), `SwipeRow` (swipe to delete on touch; keep a button for a mouse), and `.hb-hit`, which gives a small control a 44pt touch area without changing how it looks. Edits to a list (reorder, remove, add) are optimistic (`useOptimistic`), so nothing waits on the server with its buttons greyed out.
- Data reads that can outgrow one API response (1,000 rows: a whole history, a lift's every session) go through `selectAll` (`src/lib/data/paginate.ts`) with a unique order.
- A session's targets are its own (`session_exercise.target_*`, copied by `start_session`, read with `sessionTargets`), never the template's as it is now. A program's week is counted by `src/lib/program-week.ts` (through pauses, not from before a restart) everywhere.
- Changes mid-workout (swap, superset, add, remove) are that workout's only; the template, and every workout to come, changes on the Templates page. A swap after sets are logged keeps them on the movement they were done on (`swap_session_exercise`). "Done with this one" is kept with the workout (`session_exercise.ended_at`).
- What a set counts for is `src/lib/set-kinds.ts` (mirrored in `WatchAPI.swift`): a row without reps is a draft (not saved, not counted), work is every logged non-warm-up set (totals), straight sets are plain work (the plan, "same again", copy-forward). Never filter sets by hand.
- A program day counts once a workout from it is finished (or left open past the stale clock) with sets in it, and counts as the day it was started for (`session.program_day_id`; `weekDays` and `countedWorkouts` in `src/lib/program-week.ts`). Next is the first day this week not done. The streak holds each week to the plan it was trained under (`session.planned_per_week`, `weekStreak`).
- Deleting a workout with sets goes through `trash_session` (Recently deleted, 30 days, `restore_session`); an empty start is just deleted. A custom exercise a trashed workout uses is retired, never deleted, so the workout can still come back. "Roll back a day" sends the advance it showed (`expected`) and the server rolls back only that one, else nothing ("changed"). Account deletion needs a sign-in in the last ten minutes (`signedInWithin`), and Sign in with Apple again when Apple's revocation token is missing.
- Appends use `position: APPEND` (`src/lib/positions.ts`; the database places it under a lock, and moves take the same lock). Multi-row edits are one RPC (`apply_superset_changes`, `restart_program`). Hands-free sets go through `log_sets` with an id per command.
- The service worker never reloads the page (`pwa-register.tsx`): it caches only media and the offline page, and iOS's web view installs it again on every load, so reloading on a takeover was a reload loop. Never add a reload on `controllerchange`.
- Nothing in-flow pops in after the page. Data every page needs renders with it (the layout reads the workout under way alongside the profile; it isn't streamed). What only the phone can read (Health, the on-device model) is kept in module memory while the app's open, so a revisit draws it at once, and its first arrival opens by its height (`.hb-arrive`). `html` has `overflow-anchor: none`: with anchoring on, a page that held for its loader first was scrolled to the previous page's offset.
- A small native select (a template's rest, a set's type) shows its choice as text at the size of its line, with the select laid invisibly over it: a select sized under 16px makes iOS zoom, and a visible 16px select is as wide as its longest option. Accent changes go through `crossfadeTheme` (`src/lib/theme-crossfade.ts`). Every tappable row or link has a pressed state (`active:`), a step stronger than its hover tint: a touch screen never shows hover.
- Train the way the lifter trains, not only from a plan: any finished workout can be done again or kept as a template, planned from what was done (`repeat_session`, `template_from_session`), and the Log page leads with recent workouts. A past workout is logged afterwards already finished (editing mode, no clock). Finishing over 20 minutes after the last set asks whether it ended then. RPE is off unless turned on (`getShowRpe`); a set with one always shows it. After 21 days off a lift, its target starts about 10% lighter (`progression.ts`, the watch too).
- A set counts for a record (the New best banner) once it's done (the next set added, another opened, the exercise closed, the workout finished: `weighSets`), never while its numbers are being typed.
- Recovery is the body and the training together (`src/lib/recovery.ts`, `src/lib/training-load.ts`), each signal against the lifter's own four weeks and said in words; `RecoveryCall` in `HealthExtras.swift` mirrors it for the widget and the watch (change both together). Nothing read against a usual is "Learning your usual", never "Ready to push"; a reading from yesterday says so. Starter programs open to a preview before they're used (`preset-stats.ts`), and every preset exercise must exist in the library (`presets.test.ts`).
- Queued sets carry their account (`PendingSetWrite.userId`) and `offline-outbox.ts` sends them from any page, each checked on the server against the signed-in account (`replaySet`'s `userId`): signed out or switched, sending stops and every write stays. Clearing a set's reps queues a delete at once, which supersedes a save still queued or in flight. A native answer applies only while the phone still holds the token it asked with (`WidgetRefresher.refresh`), and the page's own device and widget syncs drop anything that lands after a sign-out (`accountEpoch`, bumped by `forgetThisDevice`); signing out clears everything account-made on the phone, the Recovery call included. The watch API answers a failed database read with a 500 (the watch retries), never a 404 (it gives up), and dates offline sets and finishes by the watch's clock; the watch runs one offline workout at a time. Health saves it didn't take, and "done with this one" changes that didn't reach the server, are kept on the device and sent again (`health-retry.ts`, the logger's `pendingEnds`). A new deploy never reloads `/log/`. Report failures with `reportProblem` (kind and route only, never content).
- Starter programs are marked `from_preset`; any edit makes a copy the lifter's, and only untouched, untrained starter copies are ever cleaned up. Never delete something the lifter wrote.
- A sheet with a search list takes `fill` (it keeps its height as results narrow) and every sheet sits above the keyboard (the visual viewport). Exercise search goes through `matchesExercise` (word by word, gym shorthand).
- A destructive hold (`HoldButton`) gets a promise from `onHold` and only says done when the work happened; a slide (`SlideCommit`) also confirms on two taps.
- Empty states say what goes there and offer the action that fills it. The home page shows no week, charts or recent list before the first workout.
- **The iPad app is the showcase, not a bigger iPhone.** Workouts are started and logged on the iPhone and the watch only. `isIPadApp()` (`src/lib/surface.ts`, server, from the user agent) and `useIPadApp()` (client) gate it: no Start, Resume or logging on an iPad (StartWorkoutButton renders nothing, `/log` redirects); the workout under way is watched live at `/log/[id]` (`live-view.tsx`); editing (Templates, Programs, Exercises) gets the room. Anything that starts or runs a workout checks it. Copy that names the device uses `useDeviceName()` ("this iPhone" / "this iPad").
- Navigation: a left sidebar from `md` (brand, the start-workout button, Home, History and Progress, then a LIBRARY group of Programs, Templates and Exercises, the lifter's own card at the foot). On phones a floating cut dock (`.cy-dock`): Home, History, the start button cut in acid at its centre, Progress, Library; Library opens whichever of Programs, Templates and Exercises was visited last (`useLibraryHref`), with a switcher under each one's title (`LibraryTabs`). Profile is the top bar's button; there is no full-page menu. The sidebar's start button becomes the workout under way (title, running clock, Resume), so from `md` there is no resume banner except for a session left open for hours. On a phone the banner steps aside on any page whose program card already shows the workout (`data-live-card`). The logger itself offers Discard workout, and won't finish a workout with nothing logged.
- The logger leads with the lift on the bar: the one the next set belongs to (`exerciseForNextSet`, the watch's rule; a lift with its planned sets in counts as done), its next set as a readout, and Log set, which is `addSet` (the sheet's "+ set", the Lock Screen's Log Set: same again, same save) in one tap. Open is the sheet. Still to come is a queue under it; done lifts fold to one line. A set still being typed is finished in the sheet, and editing a past workout always goes through it.
- An action that changes a workout revalidates `/history` as a layout (`revalidatePath("/history", "layout")`): the index lives there, and a page revalidation wouldn't reach it.

---

## Build Order (the original build, done)
1. Env + Supabase server/client setup (`@supabase/ssr`), middleware session refresh, Google OAuth flow, `/` login + auth-gating on `/app/*`.
2. Full schema migration via MCP: enum, all tables, FKs, indexes on `user_id` + common query columns (`session.date`, `set.session_exercise_id`).
3. RLS policies on every table. Verify by attempting a cross-user read (should return zero rows).
4. Seed `exercise` library: pull a solid starter set (~40-60 common lifts) covering every muscle_group, with mechanic/equipment/primary+secondary muscles filled. Include everything in my split: bench, incline DB press, OHP, pendlay row, seated cable row, weighted pullup, lat pulldown, lat pullover, chest-supported row, barbell curl, incline DB curl, lean-forward cable curl, preacher curl, close-grip bench, skull crusher, overhead cable extension, rope pushdown, DB/cable side delt, rear delt fly, face pull, RDL, leg press, hamstring curl, leg ext, hip adduction/abduction, calf raise.
5. Generate DB types → `database.types.ts`.
6. Aggregation views/RPCs (weekly sets per muscle, volume per muscle/week, 1RM per exercise).
7. Data-access layer: typed query functions / React hooks per entity. No raw Supabase calls scattered in components.
8. Design primitives + globals + Tailwind token wiring.
9. Screens in order: templates → log → history → progress → dashboard → exercises → settings.
10. Seed my actual 5-day split as a set of templates so I have data to see immediately (use the final split: 5 days, weak-point focus on back/biceps/triceps/side delts; Day 4 uses rear delt fly, Day 5 uses hip adduction).

## Definition of done
- `npm run build` passes clean (no TS errors, no lint errors).
- Google sign-in works end-to-end; a second Google account sees zero of the first account's data (RLS proven).
- I can: build a template, start a session from it, log sets with copy-forward, see it in history, and watch the dashboard + progress charts populate from real logged data.
- Every chart renders with real aggregated data, not mock arrays.
- Mobile `/log` is genuinely usable one-handed.

## Guardrails
- Ask before destructive migrations if data already exists. Otherwise proceed autonomously through the build order.
- Keep canonical weight in kg everywhere; convert only at display.
- Don't over-engineer: no Redux, no tRPC, no heavy state lib. Server components + Supabase + minimal client state (React state / URL params) is enough.
- Commit in logical chunks with clear messages.
