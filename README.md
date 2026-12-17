<div align="center">

# Fatty

### Know where every lift stands.

A strength tracker built like an instrument you wear: a fast mobile set logger, programs that run your week, analytics computed in Postgres, and a strength level for every main lift, from Beginner to Elite.

<br />

[![Live](https://img.shields.io/badge/live-hellblazer.vercel.app-F0E800?style=for-the-badge)](https://hellblazer.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-087EA4?style=for-the-badge&logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)
[![Tailwind](https://img.shields.io/badge/Tailwind-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![iOS](https://img.shields.io/badge/iOS-Capacitor%208-000000?style=for-the-badge&logo=apple&logoColor=white)](#ios-app)

**[Open the app →](https://hellblazer.vercel.app)** · App by [Cyrus](https://kkrwhofrags.xyz)

</div>

---

Fatty is a real, multi-user app, not a demo. Every screen reads live Postgres data behind row-level security, and sign-in is Google, or Sign in with Apple in the iPhone app. It runs on your phone two ways: as a **native iPhone app** (TestFlight), with the workout on the Lock Screen, a Home Screen widget and Apple Health, or as an installable **PWA**. Both log offline and send push reminders. Every logged set lands in one atomic `set` table; estimated 1RM, tonnage and weekly sets per muscle are computed in the database, so the phone only ever downloads the numbers it shows.

It leads with **strength levels**: each main lift's best set of the last year against the standards for your bodyweight, age and sex, and the next level is always a set you can go and lift. Under that sit the two things that move it: progress against your own numbers, and showing up week after week.

## Contents

- [Highlights](#highlights)
- [A tour of the app](#a-tour-of-the-app)
- [Logging a workout](#logging-a-workout)
- [Strength levels](#strength-levels)
- [Design](#design)
- [Performance](#performance)
- [The analytics engine](#the-analytics-engine)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Data model](#data-model)
- [Security and privacy](#security-and-privacy)
- [PWA, offline and notifications](#pwa-offline-and-notifications)
- [iOS app](#ios-app)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Conventions](#conventions)

## Highlights

- **A native iPhone app.** The same app in a Capacitor shell, built and shipped to TestFlight by GitHub Actions. The workout lives on the Lock Screen and in the Dynamic Island, with +30s and Skip for the rest right there. There are Home Screen widgets (next workout with a Start button, sets per muscle, a lift's trend) that refresh themselves after every workout, Control Center buttons, Siri ("Start Day 2 in Fatty", "Same again in Fatty" to log your next set hands-free, "What's my bench max in Fatty"), live heart rate from the watch, a Recovery read on Home from your sleep, heart and training, finished workouts go to Apple Health with their effort, and it scrolls, swipes and taps like an iOS app. A web deploy updates it instantly.
- **An Apple Watch app.** Start a workout day, log sets with the Digital Crown, rest with a countdown that taps your wrist, and record the workout to Apple Health with heart rate. Runs on watchOS 10, so the first Apple Watch SE too.
- **A set logger built for mid-set use.** It leads with the lift on the bar: its next set as a big readout ("Set 2 of 4: 100 kg × 10") and **Log set**, which logs it in one tap. What's still to come queues under it and what's done folds away. **Open** brings up the lift's focused sheet, where every new set **copies the last one forward** and last session's numbers sit above as the target. Thumb-sized steppers, a rest timer that starts itself when a set lands (shown in the sheet too, so it's in view mid-set), a live workout clock, and autosave that can't create duplicates.
- **Train the way you actually train.** Any finished workout can be done again (its exercises, with what you did as the targets) or kept as a template, and the Log page leads with your last few workouts. A workout done without the app goes in afterwards, on the day and at the time it happened. Finish long after your last set and it asks whether you finished then, so a pocketed phone doesn't record a two-hour workout. Come back after three weeks off and the targets start about 10% lighter, and say so.
- **It keeps logging offline.** Sets you log without a signal are queued on the device (IndexedDB) and uploaded when you're back, from wherever you are in the app, and Home says when some are still waiting. The logger tells you plainly when something hasn't saved yet, and picks up what another device did to the same workout (edits and deletions too).
- **Nothing you delete is gone at once.** A deleted workout goes to Recently deleted at the foot of History for 30 days, where it comes back whole. Deleting the account asks you to sign in again first.
- **New bests, as they happen.** When a working set beats your all-time best on a lift (heaviest load, or best estimated 1RM), a **New best** banner glitches in once the set is done, the screen's edge rings in your accent, the phone buzzes (the Taptic Engine in the iPhone app), and the set is tagged PR.
- **A finish screen.** Finishing a workout ends on what it did (volume, sets, time and records broken), and a level gained decodes in over the instrument grid.
- **Programs, not just templates.** Load one of five starter programs, or build your own split and run it as a multi-week block. Skip a day, pause and resume, roll back, preview a day before you start it, and swap a movement for another: in a template for every workout to come, or mid-workout for that workout alone.
- **Strength levels.** Every main lift has a level, Beginner to Elite, and the set that takes it to the next one. Your overall level is the middle of your lifts, so one standout lift can't carry it and one neglected lift can't sink it. See [Strength levels](#strength-levels).
- **A shareable card.** Export any session as a 1080×1350 PNG rendered on the server, straight to the share sheet.
- **Analytics from real data.** Weekly sets per muscle, volume trends, a year-long consistency heatmap, per-lift 1RM and volume charts, an all-time 1RM board, muscle balance and volume distribution.
- **Guarded actions.** Slide to finish a workout, hold to delete or wipe, and a 4-second undo on Skip, built from [React Bits](https://reactbits.dev) components (see `src/components/reactbits/README.md`).
- **Six accents.** The whole app re-skins from one colour channel: Acid (the default), Volt, Pink, Ice, Ember and Violet.
- **kg or lb.** Weight is always stored in kilograms and converted only for display.
- **Your account, your data.** Sign in with Google or Apple and link both to one account. Export every set as a CSV, and delete your account (and everything in it) from Settings.

## A tour of the app

| Route | What's there |
|-------|--------------|
| `/` | Landing page and sign-in (Google; Apple too in the iPhone app), a HUD poster told by the scroll: the five levels over a field of flickering glyphs, the climb from Beginner to Elite on a pinned stage (each level's name glitching in as it arrives), the app's own screens dealt as cut cards, and the bottom rung to start from. Scroll-driven CSS only; reduced motion gets every section still. Signed-in visitors go straight to the dashboard. |
| `/welcome` | First-run setup: your name, and the details your levels are measured against (birthday, sex, height, bodyweight). |
| `/dashboard` | What to do next: the **next workout** from your program, naming its first lift and today's target, with Start in thumb reach (Skip comes with an undo); without a program, the workout under way, your last workout to do again, or a first start. Under it, your strength level as a bracketed readout (the track, the next level and the lift to work on), Recovery in the iPhone app, this week against last week, a consistency heatmap, sets per muscle against the 10-20 set range, a 7D / 30D / 1Y volume chart, and your lifts' trends. |
| `/log` → `/log/[id]` | Start your next programmed day, a recent workout again, any other day, or an empty session, or log a past workout afterwards; then the set logger. |
| `/programs` → `/programs/[id]` | Your programs and the starter programs, each opening to a preview of its week before you use it. Pause, resume, roll back, preview, reorder days. |
| `/templates` | The days of your split: exercises, order, target sets, reps, rest and notes. |
| `/exercises` | The 140+ movement library, grouped by muscle, with a how-to for every movement; add your own. |
| `/history` → `/history/[id]` | An index of every session by month, numbered, searchable and filterable by template and lift; on a desktop each entry opens in a reader beside it, with newer and older steps. Open one for its stats and sets, to do it again, save it as a template, edit it, share it as a card, or delete it. |
| `/progress` | **Lifts:** your top lifts as 12-week estimated-1RM lines with the change, your latest records (each opens its session), then any lift's records, 1RM and volume, and the all-time 1RM board. **Muscles:** your weekly rep-range mix (strength, hypertrophy, endurance), then weekly sets and volume, balance and distribution. Plus every lift's level, with the set that takes it to the next. |
| `/settings` | Your profile under your strength level; your details (birthday, sex, height); bodyweight; units, accent and whether to rate sets (RPE); push reminders; Apple Health (iPhone app); sign-in methods (link Google and Apple); CSV export; Privacy and Support; reset tools and account deletion. |
| `/privacy`, `/support` | Public privacy policy and support pages, linked from the landing page and Settings. |

On a phone, a floating cut dock holds Home, History, Progress and **Library**, with Start cut in acid at its centre. Library is Programs, Templates and Exercises: the tab opens the one you used last, and a switcher under each title moves between them. Profile is the button at the right of the top bar.

On desktop a sidebar carries it all, with the library grouped under its own label. Pages pushed inside a tab (a session, a program) get an iOS back button in the top bar, and tapping the tab you're on scrolls to the top.

## Logging a workout

1. **Start.** From the dashboard's next workout, the Log tab, or a program day. The session copies that day's exercises and targets.
2. **Work the queue.** Exercises show as done, up now, or waiting. Start one and it opens in a sheet.
3. **Log sets.** The first set pre-fills from today's target; each new set copies the last straight set (never a warm-up's or a drop set's numbers). A row with no reps yet is a draft: it counts for nothing and stays on the device until it has one. Weight and reps have large steppers, and a warm-up flag is optional. RPE is off until it's turned on in Settings (a set that has one always shows it). When a set lands the rest timer starts by itself (switchable). It shows in the sheet and in the header, ±15 moves the running rest, and it survives a reload. In the app the rest is the same one on the Apple Watch: a rest started, moved or skipped on the phone (the page, the Lock Screen, Siri) is on the wrist, and one started on the watch is on the phone. Finishing saves every set and waits for the server before the finish screen and Apple Health; the finish slider also takes two taps, for anyone who can't drag.
4. **Adjust freely.** Swap a movement, add bonus exercises or remove one: it's this workout only, and your program stays as it is (change a day for good on the Templates page). Sets already logged stay on the movement they were done on; the new one comes in after it.
5. **Finish.** Slide to finish (a slide, so a stray tap mid-set can't end the workout). The duration fills in from the clock, the finish screen plays, and you land on the session. Finishing more than 20 minutes after the last set asks "Finished at 7:42, after your last set?" first; yes ends the workout, and its time, there.

**In the iPhone app** the workout is on the Lock Screen and in the Dynamic Island the whole time: the clock, the exercise you're on, sets and volume, and the rest countdown while you rest. A "Rest's up" alert arrives if the phone is locked, and tapping the activity opens the session. Elsewhere in the app, the resume banner shows the clock ticking.

Reopen a finished session from History to fix it: it opens in **editing** mode, with no live clock, and saving keeps its original finish time. A session left open by mistake stops counting after 6 hours, so you don't record a day-long workout.

**Do it again.** A finished workout's page has **Do it again** and **Save as template**, and the Log page lists your last few workouts (the latest of any that trained the same lifts) to start again. Both plan from what was done (`repeat_session`, `template_from_session`): the exercises with sets in them, in order, as many sets as were done, in the reps they were done in (unless the workout had its own targets). A repeat is off-plan, like an empty start. **Log a past workout** (on the Log page) takes the day, the start time and how long it took, and opens the logger in editing mode to fill in; it counts for Recovery and the week as when it happened. An empty one can be discarded there.

## Strength levels

Every main lift gets a level: **Beginner, Novice, Intermediate, Advanced or Elite**. They're Fatty's own standards, worked out from your sets every time and never stored, so a level moves the moment the set that earns it is logged, and the web, the widgets and the watch read the same answer (`src/lib/strength-levels.ts`, mirrored in `ios/App/Shared/StrengthLevel.swift`; the sets come from the `level_sets` RPC).

- **Against your body.** A level is a lift's estimated one-rep max against thresholds set by your bodyweight, sex and age. The four anchor lifts have thresholds written as multiples of bodyweight at a reference bodyweight (80 kg for men, 62 kg for women), scaled with bodyweight to the power 2/3 away from it, as strength scales: a heavier lifter needs more kilos but a smaller multiple. Close barbell variants are a share of their anchor (a front squat is about 0.82 of a back squat). Pull-ups and dips count the whole load moved, bodyweight plus what's added.
- **Age and sex.** Thresholds are full from 23 to 39; younger and older lifters get a gentler bar, along the age coefficients lifting federations use. "Other", or none given, uses the midpoint of the two tables.
- **Only where a kilo means the same everywhere.** Barbell lifts, their close variants and loaded bodyweight lifts get a level. Dumbbells, cables and machines differ from gym to gym, and accessories have no standards worth trusting, so those are measured against your own best instead.
- **Never earned on a guess.** The estimate is Epley's, from straight working sets only (not warm-ups, drop or rest-pause sets), with reps over 12 counted as 12. The best set of the last year counts, against your bodyweight on the day you lifted it.
- **The next level is a set to lift.** Each lift shows the set that reaches its next level at today's bodyweight and age, rounded up to what you'd load (2.5 kg or 5 lb). A set in the logger that moves a lift up says so, and a level gained plays on the finish screen.
- **Your overall level** is the middle of your lifts (the lower middle), so one standout lift doesn't carry it and one neglected lift doesn't sink it. The lift to work on is the one holding it there that's nearest its next level.
- **Under it:** each lift's change against itself (Progress leads with it), and the weeks in a row you've trained to your plan.

The anchors, as multiples of bodyweight at the reference bodyweight (below Novice is Beginner):

| Lift | Novice | Intermediate | Advanced | Elite |
|------|:------:|:------------:|:--------:|:-----:|
| Squat (men / women) | 1.0 / 0.65 | 1.5 / 1.0 | 2.0 / 1.45 | 2.6 / 1.9 |
| Bench press | 0.75 / 0.4 | 1.1 / 0.6 | 1.5 / 0.85 | 1.9 / 1.15 |
| Deadlift | 1.25 / 0.85 | 1.8 / 1.25 | 2.4 / 1.75 | 3.0 / 2.3 |
| Overhead press | 0.5 / 0.3 | 0.7 / 0.45 | 0.95 / 0.6 | 1.2 / 0.8 |

## Design

**Implant.** The app as the readout of an enhancement you wear: it measures the body, says what changed, and lights up when you level. Dark only, on true black. The everyday screens are machined and quiet, so the logger stays fast to use mid-set; the effects are spent on a few moments:
- a record (the New best banner glitches in);
- a level gained (it decodes in on the finish screen);
- who you are (your level as a bracketed readout under Home's next workout);
- the landing.

- **Two lights on black.** Acid yellow (`#f0e800`, the accent) only for what's live: the workout in progress, starting one, a record, a level. Signal cyan (`#2ee6ff`) is the instrument: history, charts, rules under readouts, focus rings. Everything else is bone text and muted grey on surfaces a step off black (`#0a1013`, `#0f181c`). The accent goes through a single `--accent-rgb` channel, so each of the six palettes re-skins everything at once; there's no light theme.
- **Words cut, numbers mono.** Chakra Petch, squared with its corners cut like the panels, carries every word; JetBrains Mono carries every figure (a figures-only face sits in front of Chakra), so a number always reads as a fixed-width readout. Upper case is for readouts and poster words (the lift on the bar, LEVEL UP, button labels); copy is sentence case.
- **The HUD kit** (`globals.css`): panels with their corners cut at 45° (`.cy-frame`, `.cy-cut`), the corner ticks of a targeting frame (`.cy-brackets`), mono readout labels (`.cy-label`), the light a live accent gives off (`.cy-glow`), and the faint instrument grid (`.cy-grid`). Nothing is a pill: the radius scale runs from 1 to 6 px.
- **Surfaces.** Not everything is a panel. Records read like a training log: ruled lines on the page, weights in right-aligned columns (History, a session's sets, PRs, all lifts). Charts sit open under a rule. Cut panels are for things you operate or focus (settings, forms, the exercise on the bar, the program card, the set editor); glass only for chrome that floats over content (the dock, the top bar, sheets, the menu).
- **Words from the numbers.** No slogans. The logger has one line, and only when the data has something to say: "7 reps at 100 kg on Bench Press beats your best." Progress opens on the lift that moved most: "+7.5 kg on its estimated max over 6 weeks", the record marked on the chart.
- **Motion.** It marks something happening and then stops:
  - a record's banner glitching in once, the screen's edge ringing in the accent;
  - a level gained decoding in on the finish screen (`reactbits/decrypt-text.tsx`);
  - the loading bar;
  - a logged set rising out of the button that logged it, the buttons under it gliding down to make room (`ui/use-glide.ts`);
  - a superset's link snapping shut as it's made;
  - the dashboard's sets-per-muscle bars growing from where each muscle stood before your latest workout, once per workout (`charts/week-growth.tsx`).

  Every page change plays the shard: bands slam across the content as the destination's name decodes, hold there reading while the page loads, then pull away to show it (`nav/shard.ts`); the wait is part of the animation, not a loader of its own, and two pages never show at once. Changing the accent crossfades the whole screen. Everything animates transform, opacity and clip-path only, nothing loops on the app's screens, and `prefers-reduced-motion` shows final frames. The landing is the one place motion follows the scroll (CSS scroll timelines, no scroll listener), and its glyph field is the one canvas, drawn only while it's on screen.
- **Nothing jumps.** The resume banner renders with the page instead of streaming in after it. What the phone reads after a page draws (Recovery, a workout's heart rate, whether Say it is available) is remembered while the app's open, so going back draws it at once, and the first time it opens its own room by its height (`.hb-arrive`). A swiped-away row closes up before it leaves, so the rows under it glide into its place. A new page always starts at its top (scroll anchoring is off), and Back returns to where you were.
- **The wait.** A page that isn't in yet holds the page change in its reading state (`RouteHold` in each `loading.tsx`); on a cold load that's the first paint, by CSS, before any script.
- **The images match.** The share cards and the link preview are drawn on the server in the same cut panels, type and level track (Satori, `src/lib/share-card-style.tsx`), and the widgets, the Live Activity and the watch use the same palette and the mark.
- **Built for phones.** Tested on Pro Max (the primary target) down to an iPhone SE and 320 pt:
  - safe-area insets everywhere;
  - a 16px input floor so iOS never zooms on focus, with small pickers (a rest time, a set's type) showing their choice at the size of their line over an invisible full-size select;
  - thumb-reach placement for the actions that matter;
  - drag-to-dismiss sheets;
  - in the iPhone app, native scrolling and gestures (see [iOS app](#ios-app)).

## Performance

- **Functions run in Tokyo** (`hnd1`), beside the Supabase database, so a page's queries don't cross an ocean.
- **Auth checks are local.** The proxy verifies the session JWT against the project's ES256 public key (`getClaims()`), instead of calling the Auth server on every navigation.
- **Heavy reads are aggregated in Postgres** (views and RPCs), so there's no pulling every set to the client and no row-cap truncation.
- **Light where it counts.** The dashboard ships no charting library; its bars are HTML. Sheets and the page change are CSS, so no animation library loads on shared routes. Recharts loads only on Progress and Settings.
- **Smooth under load.** Animations are compositor-driven (transform and opacity), so they stay smooth while the next page hydrates. The top bar's frost fades in as a layer rather than animating its blur, and charts draw without Recharts' JavaScript entrance animations.
- **Tabs open instantly, without flooding the connection.** The phone's tab bar keeps each tab's whole page warm (`nav/warm-tabs.ts`), one tab per tick and only once its copy has lapsed or a save dropped it, never the page on screen and never while a workout is being logged. The tab links don't prefetch themselves: nearly every save revalidates, and links that prefetch fetched all five pages at once after each one, which over a gym's signal was the lag. The desktop sidebar prefetches the shell, and the page change holds while the rest comes. The Resume button prefetches the workout. The client router cache also reuses recently visited pages (`staleTimes`).
- **The logger talks to the database directly.** Saving and deleting sets, "done with this one" and reading another device's changes go straight to Supabase with the lifter's session (`src/lib/logger-sync.ts`, under the same row-level security), not through server actions, which Next sends one at a time per page: one request stuck on a dead connection held every save behind it. Writes to one row land in order, each gives up after 12 seconds, one that died at once is sent again, and a set that didn't save retries by itself (3, 8, 20, then every 45 seconds, and when the app comes back). The page ignores its own writes coming back over realtime. The workout clock ticks in its own component, so the logger re-renders once a minute, not every second.
- **Starting and finishing a workout survive a dropped connection.** A phone's network drops an idle connection without saying so, and iOS re-sends a GET on a fresh one but never a POST, which every server action is: the first tap after a rest failed. `sendAgainIfDropped` (`src/lib/action-retry.ts`) sends start, repeat and finish once more when they failed with a network error within four seconds while online. Only those: a failure can also be an answer lost after the server did the work, and those three do the same thing twice (a workout under way wins; the first finish time stays), where adding an exercise would add it twice. Failure reports say which kind (network, server, timeout, a database code), never the message.
- **120 Hz on ProMotion iPhones.** The iOS app opts into high frame rates (`CADisableMinimumFrameDurationOnPhone`).

## The analytics engine

Nothing derived is stored. It's computed from the `set` grain by **security-invoker views** and **RPCs**, so RLS still applies and the client gets pre-aggregated rows.

- **Estimated 1RM (Epley):** `weight × (1 + reps / 30)`, working sets only.
- **Volume:** `Σ weight × reps` over working sets, per session, per exercise and per muscle.
- **Weekly sets per muscle:** working sets by ISO week and primary muscle; each secondary muscle counts **0.5×**, so accessory work is credited honestly.
- **Records:** heaviest weight, best estimated 1RM and best single-set volume per lift.
- **Local dates:** sessions are dated in the lifter's own timezone, not the database's UTC, so a late-night workout lands on the right day.

| Object | Kind | Used for |
|--------|------|----------|
| `v_working_set` | view | Completed, non-warm-up sets with muscle and 1RM |
| `v_session_summary` | view | Per-session volume, sets, duration, finish state |
| `v_exercise_progression` | view | Best estimated 1RM per session, per lift |
| `v_weekly_sets_per_muscle` | view | Sets and volume per muscle per ISO week |
| `exercise_stats(p_exclude_session)` | RPC | Per-lift records and progress, in one round trip |
| `last_performances(p_exercise_ids, p_exclude_session)` | RPC | "Last time" targets in the logger |
| `level_sets(...)` | RPC | Each lift's best straight set per session since a date, with the bodyweight on that day: what strength levels are worked out from |
| `rep_range_weekly(p_since)` | RPC | Working sets per week in 1-5, 6-12 and 13+ rep ranges |
| `recent_records(p_limit)` | RPC | Personal records as events: what was beaten, when, by how much |

## Tech stack

| Layer | Choice |
|-------|--------|
| Framework | **Next.js 16** (App Router, Server Components, Server Actions, `proxy.ts`) |
| UI | **React 19**, **Tailwind CSS v4** (CSS-first `@theme` tokens), Chakra Petch and JetBrains Mono (`next/font`) |
| Language | **TypeScript 6** |
| Backend | **Supabase**: Postgres, row-level security, views and RPCs, Google and Apple sign-in, Realtime |
| Auth | `@supabase/ssr`: cookie sessions, JWT verified in the proxy |
| Validation | **Zod 4** on every Server Action |
| Charts | **Recharts 3** (Progress and Settings only); HTML bars elsewhere |
| Motion | CSS first; `motion` only for the logger's counting figures and the welcome stepper |
| Push | **web-push** (VAPID) and a hand-written service worker; **APNs** for the iPhone app |
| iPhone app | **Capacitor 8** (Swift Package Manager) around the live site; Swift for ActivityKit, WidgetKit, HealthKit and App Intents |
| Apple Watch | **SwiftUI** on watchOS 10, HealthKit workout sessions, WatchConnectivity to the phone; talks to `/api/watch` itself |
| iOS builds | **GitHub Actions** macOS runners and **fastlane**, straight to TestFlight (no local Xcode) |
| Tests | **Vitest** (unit) and **pgTAP** (the database, rebuilt from migrations in CI) |
| CI | **GitHub Actions**: lint, typecheck, tests, build and a dependency audit on every push; iOS builds on native changes |
| Primitives | `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `date-fns` |

There's no Redux, no tRPC and no component library: Server Components, Supabase, and a small set of hand-built primitives.

## Architecture

```mermaid
flowchart TD
    subgraph Client["Phone / browser"]
        IOS["iPhone app (Capacitor)<br/>Live Activity, widget, Health"]
        WATCH["Apple Watch app<br/>logging, rest, heart rate"]
        SW["Service worker<br/>offline shell, push"]
        Q["Offline set queue<br/>IndexedDB"]
        UI["Client islands<br/>logger, charts, page change"]
    end

    subgraph Next["Next.js 16 on Vercel (hnd1)"]
        PX["proxy.ts<br/>session refresh + JWT check"]
        RSC["Server Components<br/>typed data layer"]
        SA["Server Actions<br/>Zod-validated writes"]
        API["Route handlers<br/>share PNG, CSV, cron, watch API"]
    end

    subgraph DB["Supabase (Tokyo)"]
        RLS["RLS on every table"]
        AGG["Views + RPCs<br/>1RM, volume, weekly sets,<br/>transactional writes"]
        AUTH["Google + Apple sign-in"]
    end

    APPLE["Apple<br/>APNs, Sign in with Apple"]

    UI --> SA
    UI --> Q
    Q --> SA
    SW -.-> UI
    PX --> RSC
    RSC --> AGG
    SA --> RLS
    AGG --> RLS
    API --> RLS
    AUTH --> PX
    IOS -->|loads the live site| PX
    WATCH -->|its own token| API
    IOS <-->|token, settings, sets| WATCH
    API --> APPLE
    SA --> APPLE
```

- **Reads** go through a typed data layer (`src/lib/data/*`), not raw Supabase calls in components.
- **Writes** are Server Actions (`src/lib/actions/*`), each validated with Zod and scoped by RLS. Anything that touches more than one row at once (starting a session, creating a program, switching the active one, loading a preset, reordering) is a single Postgres function, so it lands all-or-nothing.
- **Sessions** are refreshed and checked in `src/proxy.ts` (Next 16's replacement for middleware); pages read the verified identity from the cookie.
- **The schema** lives in `supabase/migrations` (every migration, as applied to production) plus `supabase/seed.sql` (the exercise library). CI rebuilds it from those alone and runs the database tests against it.
- **Types** are generated from the live schema into `src/lib/database.types.ts`.
- **Realtime** keeps open tabs in sync when you log from another device, and a page refreshes when you come back to it after a minute away.
- **The iPhone app** is this same site in a native shell; everything app-only sits behind `isNativeApp()`. The **watch app** is native SwiftUI with its own small API. See [iOS app](#ios-app).

## Data model

Template-based with ad-hoc override: build reusable days, run them as programs, log freely on top. Every source writes to the same `set` grain.

```
exercise            140+ global movements (user_id null) + your custom ones
workout_template ── template_exercise        a day of your split, with targets
program ─────────── program_day, program_skip   multi-week rotation, skips, pauses
session ─────────── session_exercise ── set     what you actually did
bodyweight_log      dated bodyweight entries
profile             name, sex, birthday, height, reminder hour, weekly recap,
                    onboarding (older profiles may still carry only a birth year)
push_subscription   Web Push endpoints per browser
apns_device         iPhone push tokens, claimed per phone (claim_apns_device)
apple_token         Sign in with Apple refresh tokens: service role only,
                    kept so account deletion can revoke Apple access
watch_link          device tokens (the watch's, and the iPhone's for widget
                    refreshes), stored as SHA-256 only
```

**Muscle groups** (`muscle_group` enum, 14): chest, back, side delts, rear delts, front delts, biceps, triceps, quads, hamstrings, glutes, calves, abs, forearms and traps.

Unit, accent and timezone preferences are cookies, read on the server so the first paint is already in your units and colours.

## Security and privacy

- **RLS on every table.** Every user-owned row carries `user_id`, and policies limit access to `auth.uid()`. A second account sees none of the first account's data. The exercise library is the one shared, read-only table.
- **Levels can't be forged.** Nothing stores a level: it's worked out from the lifter's own sets, read under RLS, every time it's shown, so the only way up is a logged set.
- **Google or Apple, nothing else.** Google on the web; Google or Sign in with Apple in the iPhone app, linkable to one account. No passwords and no magic links. The app's native sign-in trades an ID token carrying a hashed nonce (so a captured token can't be replayed), and only from the site's own origin.
- **Deleting an account deletes everything, and only just after signing in.** It needs a Google or Apple sign-in in the last ten minutes (the token's own sign-in record, `amr`), so a phone left unlocked isn't enough. Every table cascades from `auth.users`. Sign in with Apple access is revoked first, as App Store rules require, and a revoke that fails stops the deletion with nothing deleted; in the app the device lets go of the account first (widgets, Spotlight, the watch, notifications).
- **The database holds the line too.** CHECK constraints bound every number and name the app writes (a set has 1 to 999 reps, a template name 120 characters), so a direct API call can't store what the app's own checks would refuse.
- **Parents and children share an owner.** Every reference between a lifter's rows names (id, user_id), so knowing another lifter's ids isn't enough to attach anything to their data; a trigger does the same for custom exercises.
- **The watch has its own credential.** The iPhone app mints a random token for the watch (`linkWatch`); only its SHA-256 is stored, and signing out (revoked on the server before the session ends, with a retry) or turning the watch off in Settings revokes it. The watch clears its queue and cache when another account's token arrives, so nothing of one account is ever sent with another's. A device token unused for 90 days stops working (the app links again on opening). The watch API (`src/lib/watch/server.ts`) runs with the service role, so every query in it is scoped to the token's lifter, and tests hold it to that.
- **No secrets in the browser.** Only the Supabase URL and anon key reach the client. The service-role key, VAPID and Apple private keys and the cron secret stay on the server, and the modules that hold them import `server-only`, so pulling one into a page fails the build.
- **The server only calls out to push services.** A browser's push subscription is a URL the server later POSTs to; only the real push services' hosts are accepted (`lib/push-endpoint.ts`), so it can't be aimed anywhere else.
- **Exports are spreadsheet-safe.** Text in the CSV that would start a formula (`=`, `+`, `-`, `@`) is written as plain text.
- **No keys in the repo.** It's public: `.p8` files are git-ignored, iOS signing material lives in GitHub secrets, and server keys live in Vercel.
- **Headers.** Every response carries `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, a restrictive `Permissions-Policy`, and a `Content-Security-Policy`: scripts only from the site, connections only to the site and Supabase, plus `base-uri`, `object-src`, `frame-ancestors` and `form-action`, with violations reported to `/api/report`; Vercel adds HSTS. The cron checks its secret in constant time. Safari's Web Inspector attaches to debug and TestFlight builds only.
- **Failures are reported, people aren't.** When something fails (a save, a finish, a render), the app tells `/api/report` the kind of failure, the route with its ids masked, and the build; never who, or anything logged. It lands in the server log as one `hb-report` line.
- **Releases.** CI pins every action to a commit, Dependabot proposes dependency and action updates, a pull request touching `ios/` compiles the app, and secret scanning with push protection is on.

## PWA, offline and notifications

- **Installable.** Standalone display, maskable icons, and **iOS launch screens** for current iPhones (`scripts/generate-splash.mjs`), so a cold start shows the brand instead of a white flash. A boot screen holds that frame until the app is ready (installed app only).
- **Offline.** A hand-written service worker (`public/sw.js`): network-first pages with an offline fallback (`public/offline.html`), and media served from cache while a fresh copy is fetched behind it (stale-while-revalidate, capped at 150 files), so a replaced image shows on the next visit. It never caches Next's own scripts and styles, so a deploy can't pair new HTML with old code.
- **Offline logging.** Sets go to an IndexedDB queue first and upload when there's a connection (`offline-outbox.ts` sends them from any page, only for the account that logged them); failures are shown, retried, and never silently dropped. A new deploy never reloads a workout in progress: it waits for the next move to another page.
- **Push reminders.** Web Push (VAPID) and a **daily cron** (`/api/cron/reminders`) that nudges you when today's programmed workout isn't done. In a browser on iPhone, push works once the site is added to the Home Screen (iOS 16.4+); the iPhone app uses APNs.

## iOS app

A native iPhone and iPad app built with **Capacitor**. It's a thin shell around the live site: the app loads `https://hellblazer.vercel.app` in a WKWebView, so every web deploy updates the app too. Only native changes need a new build.

**On iPad it's a different app: the showcase, not a bigger iPhone.** Workouts are started and logged on the iPhone and the Apple Watch only. The iPad is for showing the training off and planning it:

- **No Start, Resume or logging anywhere.** The server tells the iPad app apart from the request alone ("iPad" and "Fatty" in the user agent, `src/lib/surface.ts`), so its pages render that way from the first paint. Client components ask `useIPadApp()`. `/log` sends an iPad home (or to the workout under way), Start buttons render nothing, the program card says *Start it on your iPhone or Apple Watch*, and Siri's set logging, undo and finish answer that sets are logged on the iPhone or the watch.
- **The workout under way, live.** While one runs on the phone or the watch, the sidebar carries it with **Watch live**, and `/log/[id]` on an iPad is the live board (`live-view.tsx`, worked out by `src/lib/live-board.ts`): the workout's title, a scoreboard (the running clock, working sets, volume, exercises done), the newest set at scoreboard size the moment it lands, the rest of that lift's sets and the ones still to do, and the whole card in order. Sets stream in over Supabase Realtime (`set` and `session_exercise` are in the publication; only this view subscribes). A broken record glitches the New best banner in, as on the phone. When the workout's finished the finish screen plays, then the session's page. The screen stays on while it's live.
- **Editing with room.** Templates is a list beside an editor from `lg` (on a desktop too): the template's name and day label, and each exercise's sets, reps, rest, superset and cue, with touch-sized controls.
- **Every orientation and window size.** Landscape gets the desktop composition with a sidebar; portrait from 744pt keeps the sidebar; a narrow Split View or Slide Over window gets the phone layout, with History in the tab bar where Log would be. The web view runs in mobile content mode, so WebKit doesn't ask for the desktop site and pretend to be a Mac.
- **Its own quick actions** (Progress, History, Templates) and Health text, through Info.plist's `~ipad` keys.
- **Extra-large widgets** (below), and Next workout's Start becomes *On your iPhone*.

**What's native**

- **Live workout.** A Live Activity on the Lock Screen and in the Dynamic Island for the whole session: the workout clock, the exercise you're on, sets and volume, and the rest countdown while you rest. The clocks are dates the system draws from, so they tick while the app sleeps. Tapping it opens the session. The logger sends the whole state on each change, and `WorkoutActivitySync` ends it when the server says no workout is live.
- **Rest from the Lock Screen.** While resting, the Live Activity has **+30s** and **Skip** buttons (App Intents that run in the app without opening it), and the "Rest's up" alert has **Rest 30s more**. `RestControl` updates the activity and the alert at once and leaves the change for the page, which takes it when it's next awake (`takeRestCommand`). The alert is marked Time Sensitive; it breaks through a Focus once the app ID has that capability (see setup).
- **Apple Watch app** (`ios/App/Watch`, watchOS 10+, so the first Apple Watch SE), laid out like Apple's Workout app. Start from a list of workout tiles (next programmed day first) with a 3-2-1 countdown; then swipe between Controls (End, Pause/Resume, Undo Set, Exercises), the logger, Metrics (a yellow running clock with hundredths, active calories, heart rate, sets, volume) and Now Playing. Log sets with the Digital Crown (weight and reps copy forward, with last session's set as the target; the figures roll as you turn it), or **double tap** (finger and thumb, on watchOS 11 watches that have it) to log the set shown or skip a rest with a bar in your hands. A superset's exercises carry their A1/A2 badge, and the next exercise slides in when the logger moves on, rest with a ring countdown that taps your wrist, move on to the next unfinished exercise when one's done, get an **All Sets Done** screen with End Workout after the plan's last set (or One More Set), and finish on a Summary screen. Rests follow each exercise's own length from its template, and with **heart-rate rest** the ring shows your heart rate coming down and taps your wrist (READY) once it's halfway back to resting. **No connection? It still works:** the server sends each day's plan while no workout's on, so a workout can start, log and finish on the wrist alone, and reaches the server (started, its sets re-pointed, then finished) once the watch is back online. **Complications** put it on the watch face and in the Smart Stack: this week against your plan (a segment a day), your next workout, or the workout you're in with its clock and its sets against the plan; the Smart Stack raises it through a workout and while the week's plan has days to go (`ios/App/WatchWidgets`, reading what the watch app shares through the team's keychain group). It records the workout as a HealthKit workout session with live heart rate and calories, which also keeps it on screen when you raise your wrist; the phone then skips its own Health copy. It talks to the server directly (`/api/watch`, with a token the phone hands over through WatchConnectivity), so the phone can stay in your bag; sets logged offline wait on the watch. Starting a workout on the phone opens it on the watch, sets logged on the watch appear in the phone's logger when you look, and a finish on either ends it on both.
- **Sign-in.** Google through Google's iOS SDK (Google blocks OAuth inside web views) and Sign in with Apple, listed first. Each returns an ID token with a hashed nonce, and `POST /auth/native` swaps it for the same Supabase session cookies the website's redirect flow sets. Apple's refresh token is kept server-side (`apple_token`) only so it can be revoked on account deletion.
- **Linking.** Settings → Sign-in methods connects the other provider to the same account (`linkIdentity`: Google by redirect on the web or natively in the app, Apple in the app), so either signs you in. Needs Supabase's *Allow manual linking*.
- **Feels like an app, not a web page.**
  - Rubber-band scrolling. The edge swipe back on pushed pages, with a back button in the top bar.
  - No pinch zoom, link previews or text selection on the interface. Drag down to put the keyboard away.
  - Pull to refresh with the system's spinner.
  - Swipe a workout left in History to delete it, as in Mail, with a few seconds to Undo (`SwipeRow`).
  - Search fields behave like iOS's: a Search key that puts the keyboard away, no autocorrect, a round clear button (`SearchField`).
  - The launch screen stays up until the page says it's ready, so a cold start has no blank frame.
  - Widget, Live Activity, quick action and Siri taps navigate in place rather than reloading.
- **Haptics** that match system controls: switch and stepper detents, a knock when a set lands or a rest starts, success on a finished workout or a record, and a warning when a hold-to-delete completes (`src/lib/haptics.ts`).
- **Widgets.**
  - **Next workout** for the Home Screen (small, medium) and Lock Screen (rectangular, circular, inline): the next programmed day and the week so far. The medium one has a **Start** button that begins that day. Tapping elsewhere opens Log.
  - **Sets per Muscle** (medium, large, and extra large on iPad): the dashboard's chart, this week's working sets over the 10–20 band, weak points flagged. The extra large sets every muscle in two columns beside the week's total and the weak point furthest behind.
  - **Lift Trend** (small, medium, Lock Screen): one lift's estimated max over its last 16 sessions. Long-press → Edit to pick the lift; tapping opens its progress.
  - **Strength Level** (small, medium, Lock Screen): your level, its five-segment track, the next level and the lift to work on. Before you have a level it says how to get one.
  - **Streak** (small, medium, Lock Screen, and extra large on iPad): weeks in a row you've hit your plan (a workout a week without a program), each week held to the plan it was trained under, so switching or editing a program never takes back weeks already earned (a paused week neither counts nor breaks it), and on the medium size the last twelve weeks of training as a calendar; the extra large spreads half a year across the iPad, labelled by month. It stays honest as weeks end without the app.
  - **Last PR** (small, Lock Screen): your latest new best estimated max: the lift, the set behind it, and how long ago (`src/lib/widget-moments.ts`).
  - They speak the app's language (`ios/App/Widgets/WidgetStyle.swift`, `Brand.swift`): true black, chamfered panels, monospaced figures, the accent for what's live and signal cyan for the instrument. In the Clear and Tinted Home Screen looks iOS drops the background and draws from transparency alone, so tracks are see-through rather than solid and the marks that carry the number are accentable.
  - All of them read one snapshot (`src/lib/widget-snapshot.ts`) in the App Group, and reset when the week rolls over. The app writes it when the dashboard opens, and **after any workout is finished** (on the website, in the app or on the watch) the server sends the phone a silent push; the app then fetches a fresh one from `/api/device/snapshot` with its own device token (`WidgetRefresher`), so the widgets are current without opening Fatty.
- **Apple Health.** With the switch on in Settings, finished sessions are saved as strength-training workouts, with the session's average RPE as their Effort rating in the Fitness app (iOS 18; for a workout the watch recorded, once it syncs to the phone), and logged bodyweight as body mass.
- **Recovery on Home, as a widget and on the watch.** Whether today's a day to push, from the body and the training together (`src/lib/recovery.ts`): last night's sleep and breathing rate, heart rate variability, resting and walking heart rate and the last strength workout's heart rate, read from Health on the phone (`HealthExtras.swift`) and each weighed against the lifter's own last four weeks; and Fatty's own log (`src/lib/training-load.ts`): hours since the last heavy session (one that moved 10% over the lifter's median), the last three days' sets against the usual, days in a row. Each signal is good, fair or poor, said in plain words ("HRV 47 ms, 24% under your usual 62"), and they make the call: ready to push, train as planned, or go lighter. Two weeks of sleep, HRV and resting heart rate draw beside it. Home reads Health on opening, on return and hourly; `RecoveryCall` in Swift makes the same call for the widget and the watch in a background refresh about every hour, with the training Home last handed over (`setTrainingLoad`). Nothing read from Health leaves the phone.
- **Hands-free workouts.** "Same again in Fatty" logs the next set of the workout in progress with the numbers the logger would fill in; "Log a set in Fatty" asks for the weight and reps; "Undo my last set" and "Finish my workout" (which saves to Apple Health too) round it out. The Live Activity shows the next set ("2 sets done · next 80 kg × 5") with a **Log Set** button that logs exactly that, and Log Next Set is also a Control Center and Lock Screen control for the Action button. The set intents are Live Activity intents, so they run in the app without opening it: the server picks the exercise by the shared rules (`/api/device/{set,undo,finish}`, `src/lib/watch/next-set.ts`, with the phone's device token; the page and the watch follow the same rules), and `VoiceSetLogger` updates the Live Activity, starts the rest (the exercise's own, if its template has one) and nudges the page and the watch.
- **Say your sets** (iPhone 15 Pro or newer, iOS 26, Apple Intelligence on). "3 sets of 8 at 80 on incline, last one was a grinder": type or dictate it under **Say it** in the logger (or in an exercise's sheet), check what it heard, and it's logged, effort, warm-ups and all. Said to Siri, "Log a set in Fatty" asks what you did instead of the weight and the reps. Apple's on-device model reads the words on the phone (`SetReader.swift`), so it's free, private, and works with no signal; which exercise you meant, the numbers you left out and every limit are decided by `src/lib/spoken-sets.ts`, the same on the page and, for Siri, on the server (`POST /api/device/set { heard }`). Everywhere else it isn't offered.
- **Next-time targets.** Each lift says what to aim for today ("Today's target: 82.5 kg × 6, up 2.5 kg"), from last session's sets, RPE and the template's rep range (`src/lib/progression.ts`, double progression): every set at the top of the range and the last not all-out adds weight (2.5 kg, 5 kg on the big lower-body barbell lifts, 2 kg dumbbells; 5/10 lb) and goes back to the bottom, short of the range holds the weight, otherwise one more rep. A lift back after three weeks or more off starts about 10% lighter, to the nearest step, at last time's reps ("10% under, 5 weeks off"), and the first workout after a break says so. The first set starts there in the logger, on the Lock Screen's Log Set, with "same again" to Siri and on the watch.
- **Supersets and drop sets.** Link an exercise with the next (in a template, or mid-workout) and they're a superset, labelled A1/A2 (`src/lib/supersets.ts`): logging one goes straight to its partner with no rest, and the rest comes after the round, in the logger, on the watch and by voice (`next-set.ts` `restsAfter`). "Add drop set" logs one about a fifth lighter, rounded to the plates; a set's label cycles it through plain, drop and rest-pause. A drop set counts as a full set toward weekly sets per muscle; neither kind uses up one of an exercise's planned sets or sets "same again". One module says what a set counts for (`src/lib/set-kinds.ts`, mirrored in `WatchAPI.swift`): work is every logged non-warm-up set (totals, volume, weekly sets), straight sets are the plain ones (the plan, "same again", copy-forward), and the logger, Live Activity, Siri, the live board and the watch all use it.
- **Share your week.** The Sunday recap as a card (`/api/share/week`): workouts against the plan, sets, volume, the streak, new bests and the weak point, in the app's cut panels. From This week on Home; the recap notification opens it.
- **Heart rate, read after the workout** (same iPhones as Say your sets). On a finished session the Apple Watch's heart rate from Health (`HeartInsights.swift`, on its own permission sheet) is read against when each set was logged (`src/lib/heart-insights.ts`): the exercise that pushed hardest (its peak in the half minute after the set, smoothed, since wrist readings lag and jump under a grip), recovery in the first minute of rest, rests cut short (the next set began before the heart rate was halfway back to resting, the watch's own line), time in each zone and a training load, with "usually" from the sessions read before on that phone. A trace with the sets marked, and two sentences written by Apple's on-device model from those numbers. The readings never leave the phone.
- **Siri knows your week.** "How's my week in Fatty?" answers with workouts against the plan, sets, the weak point furthest under 10 sets, and what's next. Starting a workout day is donated to Siri, so it learns the routine and suggests the day around when you usually train.
- **Live heart rate.** While the watch records, its heart rate reaches the phone every 5-15 seconds: under the clock on the Lock Screen and in the Dynamic Island, and beside Live in the logger.
- **Screen on.** The logger keeps the screen from locking during a workout (the native switch in the app, the Screen Wake Lock API on the web); Settings → Preferences turns it off.
- **Push.** APNs (`src/lib/apns.ts`) beside Web Push; the daily reminder cron sends to both. Tapping a notification opens its page.
- **Share sheet.** The share card and the CSV export go to the iOS share sheet (a web view can't download files).
- **Siri and Shortcuts** (App Intents): "Start a workout", "Start Day 2" (begins that day straight away, through `/log?start=`), "What's my bench max" (answered aloud from your bests, without opening the app), progress and history. The workout days and lifts come from the snapshot the dashboard writes.
- **Spotlight** finds your workout days (starts one) and lifts (opens its progress).
- **Control Center and the Lock Screen** (iOS 18): Start Workout and Log Next Set controls, which the Action button can run too.
- **The Sunday recap.** A push on Sunday evening (Monday morning where the daily run lands then) with the week's workouts against the plan, working sets, new bests, and the weak point furthest behind (`src/lib/weekly-recap.ts`, from the reminder cron). On by default; Settings → Notifications turns it off.
- **Home Screen quick actions** and **universal links** (`/.well-known/apple-app-site-association`) land on the right page through `NativeRouter`.
- A true-black launch screen with the mark (the chamfered F), and dark system UI.

**How it's put together**

- **The native code:** `ios/App/App` (the app's plugin `HellBlazerNativePlugin`, the view controller and router, App Intents, `WatchBridge`, Spotlight), `ios/App/Widgets` (the widgets, the Live Activity and the control), `ios/App/Shared` (compiled into both: the activity's types, the rest controls, the snapshot), `ios/App/Watch` (the watch app), `ios/App/WatchWidgets` and `ios/App/WatchShared` (its complications). `scripts/ios-configure-project.rb` edits the Xcode project without Xcode.
- **The site's side:** `src/components/native/` (`NativeShell` in the root layout: launch hand-off, in-place navigation, swipe back; plus pull to refresh, the Live Activity sync, the widget and Siri snapshot, push, and `WatchSync`, which links the watch) and `src/lib/native*.ts`. The watch's API is `src/app/api/watch/[action]` and `src/lib/watch/`.
- **Web and PWA are untouched.** Everything app-only sits behind `isNativeApp()` (`src/lib/native.ts`), and plugin code loads through dynamic imports inside that check, so the website never downloads it.
- **Offline.** App-Bound Domains are on, which lets the service worker run in the app, and `app-shell/offline.html` covers a first launch with no signal.

**Builds and TestFlight (no local Xcode)**

`.github/workflows/ios.yml` builds on a GitHub-hosted Mac whenever `ios/`, `app-shell/` or `capacitor.config.ts` changes, or by hand from the Actions tab.

- With uploads on (`IOS_TESTFLIGHT=on`), fastlane (`ios/fastlane/Fastfile`) signs the app, the widget extension and the watch app, uploads to TestFlight, then `scripts/testflight-notes.mjs` sets the commit message as **What to Test**, and the internal group (automatic distribution) gets it on their phones within minutes. Otherwise, or when run by hand with *compile only*, it just checks that everything compiles.
- **Build numbers** count up by themselves (`run number.attempt`). **To ship a new version number**, bump `MARKETING_VERSION` on every target in `ios/App/App.xcodeproj` (the app, the widgets and the watch must match). The app is on **3.0** (Fatty 3, the first App Store release: the old ranks are gone, strength levels come to a widget and the watch, the widgets, Live Activity and watch take the Implant look, the window is always dark, and the icon is the new mark; 2.10: a snapshot answer that lands after signing out or switching accounts can't redraw the widgets or unlink the new account, signing out clears the Recovery call and the training it used, Recovery says "Learning your usual" until it has a usual to read against, and the watch's offline sets match by the library exercise, so a rename while it was away keeps them; 2.9: Recovery weighs the training and more of Health and refreshes hourly, the watch opens on a home with Recovery, the week and the lifter, a finished workout's Live Activity can't come back, and a push tap that launches the app opens its page; 2.8: Siri's sets can't double on a retry, widgets refresh without notification permission and don't claim a stale next workout, Health asks per feature, the watch's offline workout never lands on the wrong one and puts back exercises the day lost, and Web Inspector is off in App Store builds; 2.7 shared the rest timer with the watch, 2.5 was the first with iPad).
- **Web changes** don't need any of this: a push to `main` reaches the app within a minute of the Vercel deploy.

**One-time setup** (a fresh Apple account or a fork)

1. Enroll in the Apple Developer Program and accept the agreements in App Store Connect.
2. Create an App Store Connect API key (Admin), then run `node scripts/ios-signing-setup.mjs --key AuthKey_XXXX.p8 --issuer <id>`. It registers the three bundle IDs (app, widgets, watch) and their capabilities (Sign in with Apple, Push, HealthKit, App Groups, Associated Domains), creates the distribution certificate, and stores everything as GitHub secrets and variables without printing any of it.
3. In the developer portal, create the App Group `group.com.kkrwhofrags.hellblazer` and attach it to the app and widget IDs (Apple has no API for this). Optionally tick **Time Sensitive Notifications** on the app's ID (also portal-only), then add `com.apple.developer.usernotifications.time-sensitive` back to `App.entitlements` so the rest alert gets through a Focus.
4. Create a server key (APNs + Sign in with Apple) and add `APPLE_TEAM_ID`, `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY` to Vercel.
5. Create the app record in App Store Connect, then `gh variable set IOS_TESTFLIGHT --body on && gh workflow run ios.yml`.
6. In TestFlight, add an internal group with automatic distribution, and install TestFlight on the phone.

**Maintenance**

- Changing the icon or launch mark: `node scripts/generate-ios-assets.mjs`.
- After adding or removing a Capacitor plugin: `npx cap sync ios`, then commit `ios/`.

## Getting started

**You'll need:** Node 20.9+ (Vercel and CI run 24), a Supabase project with the Google provider enabled, and, optionally, a VAPID key pair. The iPhone app needs an Apple Developer account and nothing on your Mac: see [iOS app](#ios-app).

```bash
npm install
# create .env.local with the variables below
npm run dev      # http://localhost:3000
```

**Environment variables**

| Variable | Required | Purpose |
|----------|:--------:|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Public anon key (safe in the browser) |
| `SUPABASE_SERVICE_ROLE_KEY` | for cron, watch, widgets | Server only. Runs the reminder cron, serves the Apple Watch API, stores Apple tokens for account deletion |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | optional | Web Push public key |
| `VAPID_PRIVATE_KEY` | optional | Web Push private key (server only) |
| `VAPID_SUBJECT` | optional | Contact for push services, e.g. `mailto:you@example.com` |
| `CRON_SECRET` | optional | Authorizes `/api/cron/reminders` |
| `APPLE_TEAM_ID` | for iOS | Apple team ID: universal links, APNs, Sign in with Apple |
| `APPLE_KEY_ID` | for iOS | ID of the Apple server key (APNs + Sign in with Apple) |
| `APPLE_PRIVATE_KEY` | for iOS | That key's `.p8` contents (server only) |

Generate a VAPID pair with `npx web-push generate-vapid-keys`. The App Store Connect API key that CI uses to sign and upload is a separate key: it lives in GitHub secrets (set by the setup script), never in Vercel.

**Supabase setup**

1. Enable the **Google** provider and add `<your-site>/auth/callback` (and `http://localhost:3000/auth/callback`) to the allowed redirect URLs. For the iPhone app, also allow its iOS Google client ID, enable **Apple** with the bundle ID `com.kkrwhofrags.hellblazer` as a client ID, and turn on **Allow manual linking** so the two can be linked.
2. Apply the schema: every migration is in `supabase/migrations` (tables, enum, RLS policies, grants, views and RPCs), exactly as applied to production. `supabase link` then `supabase db push` applies them to a new project; `supabase db start` builds a local one.
3. Seed the global exercise library: `supabase/seed.sql` (run automatically locally; paste it into the SQL editor for a hosted project).
4. New schema changes are new files in `supabase/migrations`, applied to production and kept in step with `supabase_migrations.schema_migrations`. Regenerate types into `src/lib/database.types.ts` afterwards (`supabase gen types typescript`).

**Scripts**

```bash
npm run dev      # dev server
npm run build    # production build
npm run start    # serve the production build
npm run lint     # ESLint
npm test         # Vitest
supabase db start && supabase test db   # rebuild the schema locally, run the database tests (Docker)
node scripts/generate-splash.mjs   # regenerate iOS launch screens
```

## Testing

`npm test` runs the Vitest suite, which covers the parts that are easy to get subtly wrong:

- **`strength-levels`:** each lift's level and next set against the standards (bodyweight scaling, age, sex, the rep cap, straight sets only, a threshold reached to the hundredth), and the overall level.
- **`local-date`:** dating sessions in the lifter's timezone.
- **`offline-set-queue`:** the IndexedDB queue (on `fake-indexeddb`): sessions kept apart, the latest edit winning, uploads clearing entries without losing an edit made mid-upload, and deletes.
- **`rest-timer`:** the rest timer's arithmetic.
- **`workout-clock`:** the workout clock's format, and which routes get the swipe back in the iPhone app.
- **`age`:** age from a birthday, exact to the day.
- **`watch/token`, `watch/server`:** the Apple Watch API's boundary. Unknown tokens are refused, a watch can only log to, finish or delete its own lifter's rows (including reusing another lifter's set id), weights convert from the display unit, and starts go through `start_session` as that lifter. Sets logged by voice go through the phone's token only.
- **`watch/next-set`:** which exercise a hands-free set goes to (the one being worked until its target's met, then the next unfinished, back round to any skipped, or on from one ended early), "same again"'s numbers, the Lock Screen's next set, and when a workout's done. The watch API's tests also cover undo, finish (with the average RPE as effort), logging onto the exercise the Lock Screen showed, and the plans sent for starting offline.
- **`weekly-recap`:** when the recap goes out in each timezone, and what it says.
- **`recovery`:** the Recovery call from sleep, breathing, HRV and heart rates against the lifter's own median (including too little history to compare), and with the training: the morning after a heavy session, a three-day spike, the last workout's heart rate.
- **`training-load`:** the last heavy session, the three-day load against the usual, days in a row.
- **`presets`, `preset-stats`:** every starter program's exercises exist in the library; a program's weekly sets per muscle and rep-range mix.

`supabase test db` runs `supabase/tests` (pgTAP) against a database built only from the migrations and seed: two lifters see none of each other's sessions or sets and can't change them, the watch's service-role function stays off limits, anonymous callers can't write, and `load_preset` and `start_session` build what the app expects.

**CI** (`.github/workflows/ci.yml`) runs all of it on every push to `main` and every pull request: lint, typecheck, Vitest, a production build (with placeholder keys; it needs no secrets), `npm audit` of the dependencies that ship, and the database job. Native changes are checked by the iOS workflow on a real Xcode, since there's no local one.

## Deployment

The app deploys on **Vercel**, and a push to `main` is a production deploy.

- Functions are pinned to `hnd1` (Tokyo) in `vercel.json`, next to the Supabase region.
- The reminder cron runs daily (`0 16 * * *`), which is the Hobby plan's limit. Hourly, per-user reminder times would need Pro.
- Set the environment variables above in the Vercel project (server-only keys in Production and Preview; the `APPLE_*` keys matter only in Production, which is what the app loads).
- The iPhone app follows production automatically. Only native changes go through TestFlight (see [iOS app](#ios-app)).
- CI checks every push, but Vercel deploys `main` regardless; watch the CI run for a push that matters.

## Project structure

```
src/
├── app/
│   ├── (app)/                 signed-in routes: dashboard, log, programs, templates,
│   │                          exercises, history, progress, settings
│   │   ├── layout.tsx         the app shell: nav, resume banner, page transitions
│   │   ├── loading.tsx        the loading bar (one per route)
│   │   └── error.tsx          recoverable error screen
│   ├── api/
│   │   ├── share/[id]/        session → 1080×1350 PNG (next/og)
│   │   ├── export/            your set log as CSV
│   │   ├── cron/reminders/    daily push reminders
│   │   ├── watch/[action]/    the Apple Watch app's API (bearer token)
│   │   ├── device/snapshot/   the widget snapshot, for the iPhone's background refresh
│   │   ├── device/set/        a set logged without the page (Siri, Action button, Lock Screen)
│   │   ├── device/undo/       "Undo my last set"
│   │   └── device/finish/     "Finish my workout"
│   ├── .well-known/           apple-app-site-association (universal links)
│   ├── auth/callback/         OAuth callback (and linking Google from Settings)
│   ├── auth/native/           ID-token sign-in and account linking for the iOS app
│   ├── privacy/, support/     public legal pages
│   ├── welcome/               first-run setup
│   ├── page.tsx               landing and sign-in
│   ├── layout.tsx             root: font, accent, iOS launch screens, boot screen
│   ├── error.tsx, global-error.tsx, not-found.tsx
│   ├── manifest.ts, robots.ts
│   └── globals.css            tokens, palettes, the HUD kit (Implant), motion
├── components/
│   ├── nav/                   tab bar, sidebar, top bar, library switcher, page transitions (the shard)
│   ├── native/                iOS app hooks: launch hand-off, swipe back, pull to refresh,
│   │                          Live Activity sync, widget + Siri snapshot, push taps, watch link
│   ├── auth/                  Google and Apple sign-in buttons
│   ├── legal/                 the Privacy and Support frame
│   ├── ui/                    primitives: Button, Sheet, NumberStepper, PageHeader, …
│   ├── levels/                the level hero, track and ledger
│   ├── profile/               profile header and avatar
│   ├── landing/               the landing's scenes
│   ├── reactbits/             the effects: glyph field, decrypt, scroll reveals
│   ├── charts/                HTML bar charts, Recharts views, heatmap
│   ├── program/               next-workout card, starter programs, day preview
│   └── workout/               rest timer, finish screen
├── lib/
│   ├── data/                  typed reads, per entity
│   ├── actions/               Zod-validated Server Actions
│   ├── supabase/              server, browser, proxy and service-role clients
│   ├── strength-levels.ts     strength levels
│   ├── presets.ts             starter programs
│   ├── exercise-guides.ts     a how-to for every library movement
│   ├── offline-set-queue.ts   IndexedDB queue for offline logging
│   ├── native*.ts, haptics.ts the iOS bridge (app only, loaded on demand)
│   ├── apns.ts, apple.ts      APNs sender, Apple key signing and token revocation
│   ├── watch/                 the watch API: token, protocol, service-role queries
│   └── database.types.ts      generated from the live schema
└── proxy.ts                   session refresh and route gate

public/     sw.js, offline.html, splash/
supabase/   migrations/ (the whole schema), seed.sql (exercise library),
            tests/ (pgTAP), config.toml (the local stack)
scripts/    generate-splash.mjs, generate-ios-assets.mjs, ios-signing-setup.mjs,
            ios-configure-project.rb, testflight-notes.mjs
ios/        App/App (plugin, router, intents, watch bridge), App/Widgets (widget,
            Live Activity, control), App/Shared, App/Watch (the watch app),
            fastlane/ (signing and TestFlight lane)
app-shell/  files bundled into the iOS app (offline page)
capacitor.config.ts         the iOS shell: live-site URL, web view settings, plugins
.github/workflows/ci.yml    lint, typecheck, tests, build, audit, database tests
.github/workflows/ios.yml   builds, signs and uploads the iOS app
```

## Conventions

- **Data flows one way.** Reads live in `src/lib/data`; writes are Server Actions in `src/lib/actions`, validated with Zod. No Supabase calls in components.
- **Kilograms everywhere.** Convert only at display (`src/lib/units.ts`).
- **Dates in the lifter's timezone.** Format dates on the server (or pass `today` down). Formatting in a client component during render disagrees with the server and breaks hydration.
- **Global CSS goes in a layer.** Tailwind v4 utilities live in `@layer utilities`, and any unlayered rule in `globals.css` beats them all regardless of specificity. Element defaults go in `@layer base`.
- **Motion carries meaning.** Animate transform and opacity only, don't loop, respect reduced motion, and no tap or cursor effects.
- **Keep heavy libraries off shared paths.** Anything imported by the nav or the dashboard loads for everyone.
- **App-only code behind `isNativeApp()`,** loaded with dynamic imports, so the website never downloads it.
- **No secrets in the repo.** It's public; keys live in Vercel and GitHub secrets.

---

<div align="center">

**[Fatty](https://hellblazer.vercel.app)**, built by [Cyrus](https://kkrwhofrags.xyz)

*Numbers don't lie. Make them climb.*

</div>
