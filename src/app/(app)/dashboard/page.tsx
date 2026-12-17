import type { Metadata } from "next";
import Link from "next/link";
import { WeekCardShare } from "@/components/week-card-share";
import { format, parseISO, startOfISOWeek, subWeeks } from "date-fns";
import { getCurrentWeekSetsPerMuscle, getLatestWorkoutSets, getTopLiftTrends } from "@/lib/data/analytics";
import { LiftTrends } from "@/components/charts/lift-trends";
import { streakPlan, weekStreak } from "@/lib/widget-moments";
import { getActiveSession, getRecentWorkouts, getSessionSummaries, hasAnySession } from "@/lib/data/sessions";
import { getNextLift } from "@/lib/data/next-up";
import { notebookSets } from "@/lib/coach";
import { toDisplayWeight } from "@/lib/units";
import { workoutName } from "@/lib/workout-name";
import { NextUp, type LastWorkout } from "./next-up";
import { getActiveProgramProgress, getPrograms } from "@/lib/data/programs";
import { ProgramProgressCard } from "@/components/program/program-progress-card";
import { isIPadApp } from "@/lib/surface";
import { OnboardingHero } from "./onboarding-hero";
import { PRESETS } from "@/lib/presets";
import { LevelHero } from "@/components/levels/level-hero";
import { getStrengthLevels } from "@/lib/data/strength";
import { getToday, getUnit } from "@/lib/settings";
import { SectionLabel } from "@/components/ui/page-header";
import { Delta, type DeltaTone } from "@/components/ui/tape";
import { ChartCard } from "@/components/ui/chart-card";
import { Badge } from "@/components/ui/badge";
import { WeeklySetsChart } from "@/components/charts/weekly-sets-chart";
import { VolumeTrendCard } from "@/components/charts/volume-trend-card";
import { ConsistencyHeatmap } from "@/components/charts/consistency-heatmap";
import { formatVolume } from "@/lib/units";
import { WidgetSync } from "@/components/native/widget-sync";
import { RecoveryCard } from "@/components/native/recovery-card";
import { trainingLoadFromSummaries } from "@/lib/training-load";
import { fitFigure } from "@/lib/utils";
import { OutboxNote } from "@/components/offline-outbox";

export const metadata: Metadata = { title: "Dashboard" };

export const dynamic = "force-dynamic";

/** The furthest back anything here looks: the 52-week heatmap and trend, plus a week. */
const HISTORY_WEEKS = 53;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ "week-card"?: string }>;
}) {
  const today = await getToday();
  const since = format(subWeeks(startOfISOWeek(parseISO(today)), HISTORY_WEEKS), "yyyy-MM-dd");
  const [
    weeklySets,
    latestWorkout,
    summaries,
    anySession,
    activeProgress,
    programs,
    levels,
    unit,
    activeSession,
    ipad,
    trends,
    [lastWorkout],
  ] = await Promise.all([
    getCurrentWeekSetsPerMuscle(),
    getLatestWorkoutSets(),
    // Only the window the page draws: the read stays the same size however
    // long someone has been logging.
    getSessionSummaries({ since }),
    hasAnySession(),
    getActiveProgramProgress(),
    getPrograms(),
    getStrengthLevels(),
    getUnit(),
    getActiveSession(),
    isIPadApp(),
    getTopLiftTrends(3, 12),
    getRecentWorkouts(1),
  ]);

  // What the program's next day opens with, in numbers (not while a workout
  // is under way: the card offers Resume then).
  const live = activeSession && !activeSession.stale;
  const nextTemplateId = !live && !ipad ? activeProgress?.nextDay?.template_id : null;
  // A line on the card, not the page: if it can't be read, the card and its
  // Start still come without it.
  const nextLift = nextTemplateId ? await getNextLift(nextTemplateId, unit, today).catch(() => null) : null;
  const last: LastWorkout | null = lastWorkout
    ? {
        id: lastWorkout.id,
        name: lastWorkout.title ?? workoutName(lastWorkout.exercises.map((e) => e.name)),
        date: lastWorkout.date,
        exercises: lastWorkout.exercises.map((e) => ({
          name: e.name,
          sets: notebookSets(
            e.sets.map((st) => ({ weight: toDisplayWeight(st.weightKg, unit), reps: st.reps })),
            unit,
          ),
        })),
      }
    : null;

  // A brand-new lifter (no history, no programs) gets pushed straight at a split.
  const isNewUser = !anySession && programs.length === 0;
  const featuredPreset =
    PRESETS.find((p) => p.days.length === 5) ?? PRESETS[0];
  const presetLite = (p: (typeof PRESETS)[number]) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    days: p.days.length,
    weeks: p.weeks ?? 8,
  });

  // The lifter's week, not the server's: sessions are dated in local time.
  const weekStart = startOfISOWeek(parseISO(today));
  const prevWeekStart = subWeeks(weekStart, 1);

  // A figure means more beside the one before it, so every figure is
  // measured against the same window one week back. The old dashboard showed
  // three bare totals with nothing to read them against.
  const inWeek = (from: Date, to?: Date) =>
    summaries.filter((s) => {
      if (!s.session_date) return false;
      const d = parseISO(s.session_date);
      return d >= from && (!to || d < to);
    });
  const thisWeek = inWeek(weekStart);
  const lastWeek = inWeek(prevWeekStart, weekStart);
  // The week to share: this one once it has a workout, else the last.
  const shareWeek = format(thisWeek.length > 0 ? weekStart : prevWeekStart, "yyyy-MM-dd");
  const weekCard = (await searchParams)["week-card"];
  const openWeekCard = weekCard && /^\d{4}-\d{2}-\d{2}$/.test(weekCard) ? weekCard : null;

  const sum = (rows: typeof summaries, key: "total_volume" | "working_sets") =>
    rows.reduce((n, s) => n + Number(s[key] ?? 0), 0);

  const volumeThisWeek = sum(thisWeek, "total_volume");
  const volumeLastWeek = sum(lastWeek, "total_volume");
  const workingSetsThisWeek = sum(thisWeek, "working_sets");
  const workingSetsLastWeek = sum(lastWeek, "working_sets");

  /** Percent move on last week, or null when there's no baseline to compare. */
  const move = (now: number, before: number) =>
    before > 0 ? Math.round(((now - before) / before) * 100) : null;

  const toneOf = (pct: number | null): DeltaTone =>
    pct === null || pct === 0 ? "flat" : pct > 0 ? "gain" : "loss";

  const deltaLabel = (pct: number | null) =>
    pct === null ? "first week" : pct === 0 ? "no change" : `${Math.abs(pct)}%`;

  const volumeMove = move(volumeThisWeek, volumeLastWeek);
  const setsMove = move(workingSetsThisWeek, workingSetsLastWeek);

  // Sessions read against the active program's weekly target, not last week,
  // "4 of 5 programmed" is the honest measure of a training week.
  const sessionTarget = activeProgress?.daysPerWeek ?? null;
  const sessionsTone: DeltaTone = sessionTarget
    ? thisWeek.length >= sessionTarget
      ? "gain"
      : "loss"
    : "flat";

  const recent = summaries.slice(0, 6);

  // Weeks in a row with the plan hit, as the Streak widget and the week card
  // count them: each week held to the plan it was trained under.
  const activeProgram = programs.find((p) => p.is_active) ?? null;
  const streak = weekStreak(
    summaries.flatMap((s) =>
      s.session_date && Number(s.working_sets ?? 0) > 0
        ? [{ date: s.session_date, programId: s.program_id, planned: s.planned_per_week }]
        : [],
    ),
    today,
    new Map(programs.map((p) => [p.id, streakPlan(p, today)])),
    activeProgram?.id ?? null,
  );
  const weeks = (n: number) => (n === 1 ? "1 week" : `${n} weeks`);
  const streakLine =
    streak === 0
      ? null
      : activeProgram
        ? `${weeks(streak)} in a row on plan.`
        : `${weeks(streak)} in a row with a workout.`;

  // Daily lifted tonnage (canonical kg) for the volume-trend windows, the card
  // re-buckets this client-side per selected range (7d / 30d / 1y).
  const dailyVolumeMap = new Map<string, number>();
  for (const s of summaries) {
    if (!s.session_date) continue;
    dailyVolumeMap.set(
      s.session_date,
      (dailyVolumeMap.get(s.session_date) ?? 0) + Number(s.total_volume ?? 0),
    );
  }
  const dailyVolume = [...dailyVolumeMap.entries()].map(([date, volumeKg]) => ({
    date,
    volumeKg,
  }));

  const stats: { label: string; value: string; unit?: string; delta?: React.ReactNode }[] = [
    {
      label: "Volume",
      value: formatVolume(volumeThisWeek, unit).split(" ")[0],
      unit: formatVolume(volumeThisWeek, unit).split(" ")[1],
      delta: <Delta tone={toneOf(volumeMove)}>{deltaLabel(volumeMove)}</Delta>,
    },
    {
      label: "Sets",
      value: String(workingSetsThisWeek),
      delta: <Delta tone={toneOf(setsMove)}>{deltaLabel(setsMove)}</Delta>,
    },
    {
      label: "Sessions",
      // Capped at the target: a sixth session in a five-day week reads as
      // "5/5, 1 extra", not "6/5".
      value: sessionTarget
        ? `${Math.min(thisWeek.length, sessionTarget)}/${sessionTarget}`
        : String(thisWeek.length),
      delta: sessionTarget ? (
        <Delta tone={sessionsTone}>
          {thisWeek.length > sessionTarget
            ? `${thisWeek.length - sessionTarget} extra`
            : thisWeek.length === sessionTarget
              ? "on pace"
              : `${sessionTarget - thisWeek.length} to go`}
        </Delta>
      ) : undefined,
    },
  ];


  return (
    <div className="space-y-10">
      <WidgetSync />
      <OutboxNote />
      {/* What you came to do comes first: the workout under way, the
          program's next day with its first lift and target, or the last
          workout to do again. Where you stand reads out under it (beside it
          on a desktop). */}
      <div className="grid grid-cols-1 gap-y-6 lg:grid-cols-12 lg:items-stretch lg:gap-x-8">
        {isNewUser ? (
          <OnboardingHero
            featured={presetLite(featuredPreset)}
            others={PRESETS.filter((p) => p.id !== featuredPreset.id).map(presetLite)}
            className="lg:col-[1/-1]"
          />
        ) : activeProgress ? (
          <ProgramProgressCard
            progress={activeProgress}
            activeSession={activeSession}
            href={`/programs/${activeProgress.program.id}`}
            ipad={ipad}
            nextLift={nextLift}
            className="lg:col-span-7"
          />
        ) : (
          <NextUp last={last} className="lg:col-span-7" />
        )}
        <LevelHero
          levels={levels}
          unit={unit}
          compact
          // Beside the lead; on its own where there's nothing to lead with
          // (an iPad with no program and nothing under way starts nothing).
          className={isNewUser || (!activeProgress && ipad && !live) ? "lg:col-span-7" : "lg:col-span-5"}
        />
      </div>

      {/* Before the first workout there's nothing to chart: the week, the
          heatmap, the charts and the list would be five empty boxes under the
          one thing to do, so they wait for that first session. */}

      {/* Under the level, the lifter against themselves: the main lifts'
          estimated max over the last twelve weeks. */}
      {anySession && trends.length > 0 && (
        <div className="lg:max-w-[52rem]">
          <LiftTrends lifts={trends} unit={unit} />
        </div>
      )}

      {anySession && (
        <section>
          <SectionLabel
            action={
              <span className="flex items-center gap-3">
                <span className="hidden text-[13px] text-muted min-[400px]:inline">
                  Since {format(weekStart, "EEE d MMM")}
                </span>
                <WeekCardShare week={shareWeek} open={openWeekCard} />
              </span>
            }
          >
            This week
          </SectionLabel>
          {/* Volume gets the wider column, and the figures shrink to fit, so
              "12.5k kg" still fits a 320pt phone. */}
          {/* On a desktop the figures come out of the box and onto the page at
              scoreboard size, ruled off like a readout. */}
          <div className="grid grid-cols-[1.3fr_1fr_1fr] divide-x divide-text/[0.08] border-y border-signal/25 py-4 lg:py-7">
            {stats.map((st) => (
              <div
                key={st.label}
                className="@container min-w-0 px-3 [--stat-max:1.625rem] first:pl-1 min-[400px]:px-4 min-[400px]:first:pl-1 sm:[--stat-max:2rem] lg:px-8 lg:[--stat-max:4.5rem] lg:first:pl-1"
              >
                <p className="cy-label truncate text-muted">{st.label}</p>
                <p className="mt-1.5 flex h-[1.625rem] items-end leading-none sm:h-8 lg:mt-3 lg:h-[4.5rem]">
                  <span className="whitespace-nowrap">
                    <span
                      className="font-display hb-fit text-text"
                      style={fitFigure(st.value, "var(--stat-max)", st.unit ? "1.25rem" : "0px")}
                    >
                      {st.value}
                    </span>
                    {st.unit && <span className="ml-1 text-[13px] text-muted lg:ml-2 lg:text-[17px]">{st.unit}</span>}
                  </span>
                </p>
                {st.delta && <div className="mt-1.5 lg:mt-3">{st.delta}</div>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* iPhone app only, and only once Health has something to say. */}
      <RecoveryCard load={trainingLoadFromSummaries(summaries, today)} />

      {anySession && (
        <>
          <section className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-x-10 lg:gap-y-10">
            <ChartCard
              title="Consistency"
              subtitle={streakLine ? `${streakLine} Working sets per day.` : "Working sets per day"}
              className="lg:col-span-2"
              bodyClassName="px-1 pb-2 pt-4"
            >
              <ConsistencyHeatmap summaries={summaries} today={today} />
            </ChartCard>
            <ChartCard title="Sets per muscle" subtitle="This week so far. The band is 10-20 sets, where most growth happens">
              <WeeklySetsChart data={weeklySets} latest={latestWorkout} />
            </ChartCard>
            <VolumeTrendCard daily={dailyVolume} unit={unit} today={today} />
          </section>

          <section>
            <SectionLabel
              action={
                <Link
                  href="/history"
                  className="hb-hit text-[13px] font-medium text-muted transition-colors hover:text-text"
                >
                  See all
                </Link>
              }
            >
              Recent sessions
            </SectionLabel>
            {recent.length === 0 ? (
              <p className="border-y border-text/[0.12] px-1 py-8 text-center text-[15px] text-muted">
                Nothing logged yet. Your first session starts the record.
              </p>
            ) : (
              // A ruled log, not cards; two columns on a desktop, so a row's
              // name and its totals sit close enough to read together.
              <div className="border-t border-text/[0.12] lg:grid lg:grid-cols-2 lg:gap-x-10">
                {recent.map((s) => (
                  <Link
                    key={s.session_id}
                    href={s.finished_at ? `/history/${s.session_id}` : `/log/${s.session_id}`}
                    data-shard-title={s.title ?? undefined}
                    className="flex items-center gap-3 border-b border-text/[0.08] px-1 py-3.5 transition-colors hover:bg-text/[0.03] active:bg-text/[0.05] lg:py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[15px] font-medium text-text">
                          {s.title ?? "Session"}
                        </span>
                        {!s.finished_at && <Badge variant="accent">Live</Badge>}
                      </div>
                      <p className="mt-0.5 text-[13px] text-muted">
                        {s.session_date ? format(parseISO(s.session_date), "EEE d MMM") : "No date"}
                        {!s.template_id ? ", freeform" : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      {/* A workout just opened has nothing to total yet: "0 kg, 0 sets"
                          read like a failed load. */}
                      {!s.finished_at && !Number(s.working_sets) ? (
                        <p className="text-[13px] text-muted">No sets yet</p>
                      ) : (
                        <>
                          <p className="tnum text-[15px] text-text">
                            {formatVolume(Number(s.total_volume ?? 0), unit)}
                          </p>
                          <p className="tnum mt-0.5 text-[13px] text-muted">{s.working_sets ?? 0} sets</p>
                        </>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
