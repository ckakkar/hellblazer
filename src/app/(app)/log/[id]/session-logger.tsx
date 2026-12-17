"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
} from "react";
import { format, parseISO } from "date-fns";
import { unstable_rethrow, useRouter } from "next/navigation";
import {
  ArrowDownRight,
  ArrowRight,
  Check,
  ChevronDown,
  CloudOff,
  Flame,
  Heart,
  Link2,
  Loader2,
  NotebookPen,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat2,
  Search,
  Trash2,
  TriangleAlert,
  Trophy,
  Unlink,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Badge } from "@/components/ui/badge";
import { useGlide } from "@/components/ui/use-glide";
import { Sheet } from "@/components/ui/sheet";
import { Collapse } from "@/components/ui/collapse";
import { getExerciseGuide } from "@/lib/exercise-guides";
import { Portal } from "@/components/ui/portal";
import { Input } from "@/components/ui/input";
import { TitleField } from "@/components/ui/title-field";
import { ExercisePicker } from "@/components/exercise-picker";
import { CountUp } from "@/components/reactbits/count-up";
import { RestTimerBar, RestTimerCard, useRestTimer, type RestTimerControls } from "@/components/workout/rest-timer";
import { SaySets } from "@/components/workout/say-sets";
import { FinishScreen } from "@/components/workout/finish-screen";
import SlideCommit from "@/components/reactbits/slide-commit";
import { LEVEL_NAMES, isBodyweightLift, levelAt, levelUp, setScore, type LevelBaseline, type LevelKey } from "@/lib/strength-levels";
import { cn, fitFigure, selectAllOnFocus } from "@/lib/utils";
import { coachLine, notebookSets } from "@/lib/coach";
import { isLogged, isStraight, isWork } from "@/lib/set-kinds";
import { matchesExercise } from "@/lib/exercise-search";
import { SessionDate } from "./session-date";
import { haptic } from "@/lib/haptics";
import { formatElapsed, STALE_CLOCK_MS } from "@/lib/workout-clock";
import { useNow } from "@/components/resume-banner";
import { useReportLiveSets } from "@/lib/live-workout";
import { isNativeApp } from "@/lib/native";
import { createClient } from "@/lib/supabase/client";
import { reportProblem } from "@/lib/report";
import { useKeepAwake } from "@/lib/keep-awake";
import { exerciseForNextSet, metTarget, nextSetLabel, restsAfter, sameAgain, type PlanExercise } from "@/lib/watch/next-set";
import { slotLabel, supersetSlots, type SupersetSlot } from "@/lib/supersets";
import { BREAK_DAYS, daysBetween, nextTarget, targetLabel, targetReason, type Target } from "@/lib/progression";
import type { SpokenExercise, SpokenSet } from "@/lib/spoken-sets";
import { healthSyncOn, onNative, withNative, type WorkoutActivityState } from "@/lib/native-plugins";
import { saveToHealthOrKeep } from "@/lib/health-retry";
import {
  fromDisplayWeight,
  toDisplayWeight,
  trimNum,
  type Unit,
} from "@/lib/units";
import { MUSCLE_LABEL, type Muscle } from "@/lib/muscles";
import type { Exercise } from "@/lib/data/exercises";
import type {
  ExercisePR,
  LastPerformance,
  SessionDetail,
  SessionTarget,
} from "@/lib/data/sessions";
import {
  getQueuedSets,
  nextStamp,
  queueSet,
  removeQueuedSet,
  type PendingSetWrite,
} from "@/lib/offline-set-queue";
import {
  addSessionExercise,
  discardSession,
  finishSession,
  removeSessionExercise,
  setSessionSuperset,
  swapSessionExercise,
  updateSessionMeta,
} from "@/lib/actions/sessions";
import { deleteSetNow, failureCode, readSessionSets, saveSetNow, setEndedNow } from "@/lib/logger-sync";
import { LiftNote, useLiftNotes } from "@/components/lift-note";
import type { LiftNotes } from "@/lib/data/lift-notes";
import { sendAgainIfDropped } from "@/lib/action-retry";

type SetKind = "drop" | "rest_pause" | null;
type LocalSet = {
  id: string;
  weight: number | null;
  /** The weight as stored, in kg, for a set that came from the server (or
   *  the device queue, or the watch). Display weights are rounded to the
   *  plate step, so re-saving a set the lifter didn't touch (a renumber,
   *  say) keeps this rather than the rounded figure. */
  kg?: number;
  reps: number | null;
  rpe: number | null;
  isWarmup: boolean;
  /** A drop or rest-pause set; null for a plain one. */
  kind: SetKind;
  /** When it was first logged on this device (epoch ms), kept through edits
   *  and retries, so a set that only reaches the server later still says
   *  when it was done. Absent for one that came from the server. */
  loggedAt?: number;
  /** When the server says it was logged (epoch ms), for one that came from
   *  it: with loggedAt, when the last set was done. */
  at?: number;
};

/** A set as the shared rules count it (set-kinds.ts). */
const counted = (s: LocalSet) => ({ warmup: s.isWarmup, kind: s.kind, reps: s.reps });
/** Counts toward the workout's sets and volume: not a warm-up, not a draft. */
const work = (s: LocalSet) => isWork(counted(s));

type LocalExercise = {
  seId: string;
  exerciseId: string;
  name: string;
  primaryMuscle: Muscle;
  note: string | null;
  /** Its superset group (supersets.ts); null on its own. */
  superset: number | null;
  sets: LocalSet[];
};

/**
 * The kg to save for a set: what's stored, while the weight shown is still
 * that stored weight rounded; otherwise the weight shown, converted.
 */
function storedKg(set: LocalSet, unit: Unit): number {
  const shown = Number.isFinite(set.weight ?? NaN) ? (set.weight as number) : 0;
  if (set.kg != null && toDisplayWeight(set.kg, unit) === shown) return set.kg;
  return fromDisplayWeight(shown, unit);
}

// Running personal-best tracker per exercise. `hadHistory` gates the New best
// callout to exercises with prior-session data, so a brand-new lift never fires.
type PrBest = { weight: number; est1rm: number; hadHistory: boolean };

/** The stat strip's figures: scale with the phone, and fit their column. */
const STAT_SIZE = "clamp(1.25rem, 5.4vw, 1.625rem)";

/** Finishing this long after the last set asks whether the workout ended then. */
const LATE_FINISH_MS = 20 * 60_000;
/** How long a save that didn't land waits before trying again by itself. */
const RETRY_DELAYS_MS = [3_000, 8_000, 20_000, 45_000];

/** "7:42" (or "19:42"), as the device writes the time. */
function clockTime(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/**
 * Live connectivity. useSyncExternalStore rather than state+effect so the
 * server render and hydration agree (assume online) and no setState happens
 * inside an effect.
 */
function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/**
 * The Apple Watch's heart rate while it records this session (iOS app).
 * It arrives every 5 to 15 seconds; a minute without one means the watch
 * stopped, and the reading goes.
 */
function useWatchHeartRate(sessionId: string, live: boolean): number | null {
  const [bpm, setBpm] = useState<number | null>(null);
  useEffect(() => {
    if (!live) return;
    let stale: number | undefined;
    const off = onNative("heartRate", (data) => {
      if (data.sessionId !== sessionId) return;
      setBpm(data.bpm);
      window.clearTimeout(stale);
      stale = window.setTimeout(() => setBpm(null), 60_000);
    });
    return () => {
      off();
      window.clearTimeout(stale);
    };
  }, [sessionId, live]);
  return live ? bpm : null;
}

export function SessionLogger({
  session,
  exerciseLibrary,
  lastPerformances,
  targets: sessionTargets,
  exercisePRs,
  unit,
  levels = null,
  showRpe = false,
  lastWorkoutDate = null,
  liftNotes = {},
}: {
  session: SessionDetail;
  exerciseLibrary: Exercise[];
  lastPerformances: Record<string, LastPerformance>;
  /** The template's sets and rest per session exercise (by seId). */
  targets: Record<string, SessionTarget>;
  exercisePRs: Record<string, ExercisePR>;
  unit: Unit;
  /** Where each lift with a level stood before this workout (by exercise
   *  id), to say when a set takes one up. Null: no level-ups called. */
  levels?: LevelBaseline | null;
  /** Ask for each set's RPE (Settings; off by default). A set with one shows it anyway. */
  showRpe?: boolean;
  /** The last workout with sets before this one (yyyy-MM-dd), for "first in N weeks". */
  lastWorkoutDate?: string | null;
  /** The lifter's own notes on movements, by exercise id (any movement, so one swapped in has its note). */
  liftNotes?: LiftNotes;
}) {
  const [, startNav] = useTransition();
  const { notes, unsaved: unsavedNotes, save: saveNote } = useLiftNotes(liftNotes, session.user_id);
  const router = useRouter();
  // A movement swapped in after sets were logged keeps the one it replaced's
  // targets; the rest are the session's own.
  const [carriedTargets, setTargets] = useState<Record<string, SessionTarget>>({});
  const targets = useMemo(() => ({ ...sessionTargets, ...carriedTargets }), [sessionTargets, carriedTargets]);
  const [finishing, setFinishing] = useState(false);
  // Throwing the workout away: asked once, then gone.
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [picker, setPicker] = useState(false);
  const [flashId, setFlashId] = useState<string | null>(null);
  // A superset just made from the sheet: its line snaps in, once.
  const [linkedId, setLinkedId] = useState<string | null>(null);
  // The finish screen, once the workout's finished (or a past one's saved).
  const [victory, setVictory] = useState<"done" | "saved" | null>(null);
  // What the finish screen counts: the workout as the server has it. Null
  // when nothing was lost (the page's own sets are the server's).
  const [finishedAs, setFinishedAs] = useState<{ exercises: LocalExercise[]; lost: Set<string> } | null>(null);
  const [activeSeId, setActiveSeId] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(
    session.duration_min ?? null,
  );
  // The landing and link animations play once; reopening a sheet doesn't replay them.
  useEffect(() => {
    if (!flashId) return;
    const t = setTimeout(() => setFlashId(null), 700);
    return () => clearTimeout(t);
  }, [flashId]);
  useEffect(() => {
    if (!linkedId) return;
    const t = setTimeout(() => setLinkedId(null), 900);
    return () => clearTimeout(t);
  }, [linkedId]);

  // Live workout clock: ticks from when the session was started (created_at).
  const startedAt = new Date(session.created_at).getTime();
  // From the first render (the server's clock in the page's HTML), so a
  // workout left open for hours never shows as live for a moment.
  const [elapsed, setElapsed] = useState(() => Date.now() - startedAt);
  const elapsedMin = Math.max(1, Math.round(elapsed / 60000));
  // Reopening a finished session to fix it is not a workout in progress: no
  // live badge, no running clock, and saving keeps its logged duration. A
  // clock past STALE_CLOCK_MS is a session someone forgot to finish; it stops
  // reading as time trained and nothing is auto-recorded from it.
  const isEditing = session.finished_at != null;
  const clockLive = !isEditing && elapsed <= STALE_CLOCK_MS;
  const autoDuration = clockLive ? elapsedMin : null;
  const timeLabel = clockLive
    ? formatElapsed(elapsed)
    : duration
      ? `${duration} min`
      : "Not timed";
  // Mirrors the title field (saved on blur) for the Live Activity.
  const [title, setTitle] = useState(session.title ?? "Workout");
  // Exercises added mid-session via "Advance", bonus work, tagged in the queue.
  const [advanceIds, setAdvanceIds] = useState<Set<string>>(new Set());
  // Sets that broke a personal best this session, and the banner showing the
  // latest record or level reached.
  const [prSets, setPrSets] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState<{
    /** "New best", or the level reached. */
    word: string;
    name: string;
    label: string;
    value: string;
  } | null>(null);
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set once this session is in Apple Health, so a retried finish doesn't add it twice.
  const savedToHealth = useRef(false);
  // A change that needs the server and couldn't reach it (add, swap, remove,
  // finish). Shown as a toast above the exercise sheet, since most of these
  // are triggered from inside it.
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // "last:" targets for movements added mid-session, which the page's
  // server-rendered lastPerformances never included.
  const [addedLast, setAddedLast] = useState<Record<string, LastPerformance>>(
    {},
  );
  const lastFor = (exerciseId: string): LastPerformance | undefined =>
    addedLast[exerciseId] ?? lastPerformances[exerciseId];
  const liftById = useMemo(() => new Map(exerciseLibrary.map((e) => [e.id, e])), [exerciseLibrary]);
  // Today's target on a lift (progression.ts): last time's sets against the
  // template's rep range. The first set starts there.
  const targetFor = (ex: { seId: string; exerciseId: string }): Target | null => {
    const lift = liftById.get(ex.exerciseId);
    const last = lastFor(ex.exerciseId);
    return nextTarget({
      // Back after weeks off, it starts lighter.
      daysOff: last ? daysBetween(last.session_date, session.date) : null,
      last: (last?.sets ?? []).map((s) => ({
        weight: toDisplayWeight(s.weight_kg, unit),
        reps: s.reps,
        rpe: s.rpe,
      })),
      range: targets[ex.seId]?.reps ?? null,
      plannedSets: targets[ex.seId]?.sets ?? null,
      lift: {
        equipment: lift?.equipment ?? null,
        mechanic: lift?.mechanic ?? null,
        primaryMuscle: lift?.primary_muscle ?? null,
      },
      unit,
    });
  };

  const [exercises, setExercises] = useState<LocalExercise[]>(() =>
    session.session_exercise.map((se) => ({
      seId: se.id,
      exerciseId: se.exercise_id,
      name: se.exercise?.name ?? "Exercise",
      primaryMuscle: se.exercise?.primary_muscle ?? "chest",
      note: se.note,
      superset: se.superset,
      sets: se.set.map((s) => ({
        id: s.id,
        weight: toDisplayWeight(s.weight_kg, unit),
        kg: Number(s.weight_kg),
        reps: s.reps,
        rpe: s.rpe,
        isWarmup: s.is_warmup,
        kind: s.kind === "drop" || s.kind === "rest_pause" ? (s.kind as SetKind) : null,
        at: Date.parse(s.created_at),
      })),
    })),
  );

  // Exercises the lifter ended by hand, short of their target or not: the
  // Lock Screen moves on from these (unlike `completed`, which also marks
  // everything already started when a session is reopened).
  // Kept with the workout (session_exercise.ended_at), so the watch, Siri and
  // a reload agree on what's next.
  const [endedHere, setEndedHere] = useState<Set<string>>(
    () => new Set(session.session_exercise.filter((se) => se.ended_at).map((se) => se.id)),
  );

  // Exercises are done in order. An exercise counts as "done" once it's been
  // ended. Picking a workout back up (a reload, the app reopened), what's
  // behind you is done and what you were in the middle of isn't: done is
  // ended by hand, its planned sets all logged, or left behind for a later
  // exercise that has sets. The last one worked on (with its superset
  // partners) stays open until its plan is met. Every exercise with a set
  // used to start done, so one set into four sent the logger to the next.
  const [completed, setCompleted] = useState<Set<string>>(() => {
    const rows = session.session_exercise;
    let last = -1;
    rows.forEach((se, i) => {
      if (se.set.length > 0) last = i;
    });
    const lastGroup = last >= 0 ? rows[last].superset : null;
    return new Set(
      rows
        .filter((se, i) => {
          if (se.ended_at) return true;
          if (se.set.length === 0) return false;
          const planned = targets[se.id]?.sets ?? null;
          const straight = se.set.filter((s) => isStraight({ warmup: s.is_warmup, kind: s.kind, reps: s.reps })).length;
          if (planned != null && straight >= planned) return true;
          return !(i === last || (lastGroup != null && se.superset === lastGroup));
        })
        .map((se) => se.id),
    );
  });

  // Prior all-time working-set bests per exercise, for the New best callout.
  // Seeded from previous sessions (DB), then folded with any sets already logged
  // in this one so a resumed session won't re-fire on numbers you already hit.
  const prBest = useRef<Map<string, PrBest> | null>(null);
  if (prBest.current === null) {
    const m = new Map<string, PrBest>();
    for (const [exId, pr] of Object.entries(exercisePRs)) {
      m.set(exId, {
        weight: pr.bestWeightKg,
        est1rm: pr.bestEst1rm,
        hadHistory: pr.bestWeightKg > 0,
      });
    }
    for (const se of session.session_exercise) {
      for (const s of se.set) {
        if (s.is_warmup) continue;
        const w = Number(s.weight_kg ?? 0);
        const e = w * (1 + Number(s.reps ?? 0) / 30);
        const cur = m.get(se.exercise_id) ?? {
          weight: 0,
          est1rm: 0,
          hadHistory: false,
        };
        m.set(se.exercise_id, {
          weight: Math.max(cur.weight, w),
          est1rm: Math.max(cur.est1rm, e),
          hadHistory: cur.hadHistory,
        });
      }
    }
    prBest.current = m;
  }

  // Levels are worked out from the workout's sets as they stand, against
  // where each lift stood before it (the baseline leaves this workout out),
  // the way Progress will read them: a deleted set stops counting, a set
  // logged before the page was reloaded still does, and a weight shown
  // rounded counts at what's stored. Only lifts trained this year before
  // this workout: a lift's first sets are where it starts, not a step up.
  // A set loaded unfinished doesn't count (Progress leaves it out) until
  // it's saved here.
  const uncompleted = useRef<Set<string> | null>(null);
  if (uncompleted.current === null) {
    uncompleted.current = new Set(
      session.session_exercise.flatMap((se) => se.set.filter((x) => x.is_completed === false).map((x) => x.id)),
    );
  }
  const levelOf = useCallback(
    (exerciseId: string, x: LocalSet): number | null => {
      const lift = levels?.lifts[exerciseId];
      if (!levels || !lift || lift.score == null) return null;
      if (!countsForLevel(x.isWarmup, x.kind) || !(Number(x.reps) > 0) || uncompleted.current?.has(x.id)) return null;
      return setScore(lift, storedKg(x, unit), Number(x.reps), levels.bodyweightKg);
    },
    [levels, unit],
  );
  // The level each set last announced, so an edit that stays there doesn't say it again.
  const announced = useRef(new Map<string, LevelKey>());

  // Mirror of state for debounced saves to read the latest values.
  const ref = useRef(exercises);
  useEffect(() => {
    ref.current = exercises;
  }, [exercises]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pendingSaves = useRef<Map<string, string>>(new Map());
  // Deleted sets whose delete the server hasn't confirmed: set id → its
  // session_exercise id. They're gone from the screen, so retries look here.
  const pendingDeletes = useRef<Map<string, string>>(new Map());
  // Every set removed on this page, so a pull of the server's copy that was
  // already in flight can't bring one back (see the watch merge below).
  const deletedHere = useRef<Set<string>>(new Set());
  // When each set was last changed here, and when an exercise was last added,
  // removed or swapped here: a pull of the server's copy leaves those alone
  // for a few seconds, while the server catches up (see the pull below).
  const touched = useRef<Map<string, number>>(new Map());
  const lastStructural = useRef(0);

  // Save health. `failed` holds the ids of sets the server never accepted, so
  // they can be retried and, crucially, shown.
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [inFlight, setInFlight] = useState(0);
  const [confirmFinish, setConfirmFinish] = useState(false);
  // Finishing long after the last set: when it was, and which answer was picked.
  const [endAsk, setEndAsk] = useState<{ at: number; force: boolean; chosen?: "then" | "now" } | null>(null);
  // Remounts the finish slider after a failed finish, so it's ready again.
  const [slideKey, setSlideKey] = useState(0);
  const online = useOnline();
  const wasOffline = useRef(false);
  // "Done with this one" (or picked back up) that didn't reach the server:
  // session exercise id → ended. Kept on the device with the workout, so a
  // reload doesn't lose it, and sent again on opening, when the connection's
  // back, and after any save that lands.
  const pendingEnds = useRef<Map<string, boolean>>(new Map());
  const endsKey = `hb:ends:${session.id}`;
  const storeEnds = useCallback(() => {
    try {
      if (pendingEnds.current.size > 0) window.localStorage.setItem(endsKey, JSON.stringify([...pendingEnds.current]));
      else window.localStorage.removeItem(endsKey);
    } catch {
      // Storage blocked: it's kept for as long as the page is open.
    }
  }, [endsKey]);
  const failedRef = useRef(failed);
  useEffect(() => {
    failedRef.current = failed;
  }, [failed]);

  const weightStep = unit === "lb" ? 5 : 2.5;

  const toQueuedWrite = useCallback(
    (seId: string, set: LocalSet, setNumber: number): PendingSetWrite => ({
      id: set.id,
      userId: session.user_id,
      sessionId: session.id,
      sessionExerciseId: seId,
      setNumber,
      weightKg: storedKg(set, unit),
      reps: Number.isFinite(set.reps ?? NaN) ? (set.reps as number) : 0,
      rpe: set.rpe,
      isWarmup: set.isWarmup,
      kind: set.kind,
      loggedAt: set.loggedAt,
      updatedAt: nextStamp(),
    }),
    [session.id, session.user_id, unit],
  );

  const clearFailed = useCallback((setId: string) => {
    setFailed((prev) => {
      if (!prev.has(setId)) return prev;
      const next = new Set(prev);
      next.delete(setId);
      return next;
    });
  }, []);

  // Every upload under way, so finishing can wait for the last of them.
  const uploads = useRef<Set<Promise<boolean>>>(new Set());
  const track = useCallback((upload: Promise<boolean>) => {
    uploads.current.add(upload);
    void upload.finally(() => uploads.current.delete(upload));
    return upload;
  }, []);

  // The sets the server has, or may have: those the page opened with, and
  // each one with a save queued, under way or done since. Clearing one's
  // reps makes it a draft again, and a draft isn't a set, so the server's
  // copy has to go (see persist), even when the save that would make it is
  // still on the device or in the air: the delete goes after it, and wins.
  const onServer = useRef<Set<string>>(
    new Set(session.session_exercise.flatMap((se) => se.set.map((s) => s.id))),
  );
  // Each set as the server last took it, for the finish screen: a workout
  // finished with a save that failed shows what was kept, never the typed
  // set that was lost. Filled from the page's own sets once they're built.
  const confirmed = useRef<Map<string, LocalSet> | null>(null);
  if (confirmed.current === null) {
    confirmed.current = new Map(
      exercises.flatMap((e) => e.sets.filter((st) => onServer.current.has(st.id)).map((st) => [st.id, st] as const)),
    );
  }
  const deleteRef = useRef<(seId: string, setId: string) => Promise<boolean>>(async () => true);
  const resendEndsRef = useRef<() => void>(() => {});
  // Each set's latest operation (a save queued or sent, a delete), counted,
  // so an older operation's answer can't undo what a newer one set up: a
  // delete acknowledged after the set was typed again leaves it "on the
  // server" for the next clear to delete.
  const ops = useRef<Map<string, number>>(new Map());
  const nextOp = (setId: string) => {
    const n = (ops.current.get(setId) ?? 0) + 1;
    ops.current.set(setId, n);
    return n;
  };

  /** Saves a set. Resolves to whether the server has it as the page does (a draft: not at all). */
  const persist = useCallback(
    (seId: string, set: LocalSet, setNumber: number): Promise<boolean> => {
      // No reps: a draft, kept on this page until it has some. One the
      // server already has (its reps just cleared) leaves the server, or it
      // would keep counting the old reps while the page shows none.
      if (!isLogged(set.reps)) {
        return onServer.current.has(set.id) ? deleteRef.current(seId, set.id) : Promise.resolve(true);
      }
      touched.current.set(set.id, Date.now());
      const write = toQueuedWrite(seId, set, setNumber);
      // This save supersedes a delete of the set still pending (its reps
      // cleared, then typed again).
      nextOp(set.id);
      onServer.current.add(set.id);
      pendingDeletes.current.delete(set.id);
      setInFlight((n) => n + 1);
      return track(queueSet(write)
        .catch(() => undefined)
        .then(() =>
          saveSetNow(
            {
              id: write.id,
              sessionExerciseId: write.sessionExerciseId,
              setNumber: write.setNumber,
              weightKg: write.weightKg,
              reps: write.reps,
              rpe: write.rpe,
              isWarmup: write.isWarmup,
              kind: write.kind ?? null,
              loggedAt: write.loggedAt,
            },
            session.user_id,
          ),
        )
        .then(async () => {
          // Only clears the copy this upload carried. A newer edit queued
          // meanwhile stays on the device until its own upload lands.
          await removeQueuedSet(set.id, write.updatedAt).catch(() => undefined);
          onServer.current.add(set.id);
          confirmed.current?.set(set.id, set);
          clearFailed(set.id);
          // The server's reachable: anything "done with this one" still owed goes too.
          resendEndsRef.current();
          return true;
        })
        .catch((err: unknown) => {
          // Keep the device copy and expose the failed upload. The row can now
          // survive a reload, but the lifter still deserves honest sync status.
          setFailed((prev) => new Set(prev).add(set.id));
          reportProblem("set-save-failed", failureCode(err));
          return false;
        })
        .finally(() => setInFlight((n) => Math.max(0, n - 1))));
    },
    [toQueuedWrite, clearFailed, track, session.user_id],
  );

  // Deletes go through the device queue too, as a tombstone, so a set removed
  // offline stays removed after a reload instead of reappearing from the
  // server's copy. Writes to one set go in the order they were made
  // (logger-sync.ts), so an earlier save of it can't land after this.
  const tombstoneOf = useCallback(
    (seId: string, setId: string): PendingSetWrite => ({
      id: setId,
      userId: session.user_id,
      sessionId: session.id,
      sessionExerciseId: seId,
      setNumber: 0,
      weightKg: 0,
      reps: 0,
      rpe: null,
      isWarmup: false,
      updatedAt: nextStamp(),
      deleted: true,
    }),
    [session.id, session.user_id],
  );
  const persistDelete = useCallback(
    (seId: string, setId: string) => {
      const tombstone = tombstoneOf(seId, setId);
      const op = nextOp(setId);
      pendingDeletes.current.set(setId, seId);
      touched.current.set(setId, Date.now());
      setInFlight((n) => n + 1);
      return track(queueSet(tombstone)
        .catch(() => undefined)
        .then(() => deleteSetNow(setId))
        .then(async () => {
          // The server no longer has it: nothing of it to show at the finish
          // (a save of it typed again afterwards puts it back when it lands).
          confirmed.current?.delete(setId);
          await removeQueuedSet(setId, tombstone.updatedAt).catch(
            () => undefined,
          );
          // Typed again since this delete went out: that save stands.
          if (ops.current.get(setId) === op) {
            pendingDeletes.current.delete(setId);
            onServer.current.delete(setId);
            clearFailed(setId);
          }
          return true;
        })
        .catch(() => {
          setFailed((prev) => new Set(prev).add(setId));
          return false;
        })
        .finally(() => setInFlight((n) => Math.max(0, n - 1))));
    },
    [tombstoneOf, clearFailed, track],
  );
  useEffect(() => {
    deleteRef.current = persistDelete;
  }, [persistDelete]);

  // Restore device-local writes before the lifter touches the screen. Queued
  // values win over the older server snapshot, then replay automatically when
  // a connection is available. This is what makes closing an offline PWA safe.
  useEffect(() => {
    let cancelled = false;
    void getQueuedSets(session.id)
      .then((writes) => {
        if (cancelled || writes.length === 0) return;
        // A write whose exercise no longer exists has nothing to attach to:
        // drop it, rather than raise a "didn't save" warning no retry can clear.
        const known = new Set(ref.current.map((exercise) => exercise.seId));
        for (const write of writes) {
          if (!known.has(write.sessionExerciseId)) {
            void removeQueuedSet(write.id).catch(() => undefined);
          }
        }
        const live = writes.filter((write) => known.has(write.sessionExerciseId));
        if (live.length === 0) return;
        const upserts = live.filter((write) => !write.deleted);
        const deletes = live.filter((write) => write.deleted);
        const deletedIds = new Set(deletes.map((write) => write.id));
        // A save waiting on the device may already have reached the server
        // (its answer lost): clearing the set's reps has to delete it.
        for (const write of upserts) onServer.current.add(write.id);

        const next = ref.current.map((exercise) => {
          const pending = upserts.filter(
            (write) => write.sessionExerciseId === exercise.seId,
          );
          const hasDeleted = exercise.sets.some((set) => deletedIds.has(set.id));
          if (pending.length === 0 && !hasDeleted) return exercise;

          const sets = exercise.sets.filter((set) => !deletedIds.has(set.id));
          for (const write of pending) {
            const restored: LocalSet = {
              id: write.id,
              weight: toDisplayWeight(write.weightKg, unit),
              kg: write.weightKg,
              reps: write.reps,
              rpe: write.rpe,
              isWarmup: write.isWarmup,
              kind: write.kind ?? null,
              loggedAt: write.loggedAt,
            };
            const existing = sets.findIndex((set) => set.id === write.id);
            if (existing >= 0) sets[existing] = restored;
            else {
              sets.splice(
                Math.min(write.setNumber - 1, sets.length),
                0,
                restored,
              );
            }
          }
          return { ...exercise, sets };
        });
        ref.current = next;
        setExercises(next);
        for (const write of deletes) {
          pendingDeletes.current.set(write.id, write.sessionExerciseId);
        }
        setFailed((prev) => {
          const restored = new Set(prev);
          live.forEach((write) => restored.add(write.id));
          return restored;
        });

        if (navigator.onLine) {
          for (const write of deletes) {
            void persistDelete(write.sessionExerciseId, write.id);
          }
          for (const write of upserts) {
            const exercise = next.find(
              (candidate) => candidate.seId === write.sessionExerciseId,
            );
            const set = exercise?.sets.find(
              (candidate) => candidate.id === write.id,
            );
            if (exercise && set) {
              void persist(exercise.seId, set, write.setNumber);
            }
          }
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [persist, persistDelete, session.id, unit]);

  // Re-send every change that failed. Numbers are recomputed from current
  // positions, so a retry after a delete still writes the right set_number.
  const retryFailed = useCallback(() => {
    for (const setId of failedRef.current) {
      const deletedFrom = pendingDeletes.current.get(setId);
      if (deletedFrom) {
        void persistDelete(deletedFrom, setId);
        continue;
      }
      for (const ex of ref.current) {
        const idx = ex.sets.findIndex((s) => s.id === setId);
        if (idx >= 0) {
          void persist(ex.seId, ex.sets[idx], idx + 1);
          break;
        }
      }
    }
  }, [persist, persistDelete]);

  // Another device's changes to this workout: the Apple Watch, Siri, or the
  // same account in another browser. Pulled when the page comes back to the
  // screen, when the watch says it logged something, and when the database
  // says a set or exercise changed. The server's copy is taken only for sets
  // with nothing pending here (queued, failed, mid-save, or touched in the
  // last few seconds), so a pull can't undo an edit, resurrect a set deleted
  // here, or drop one not yet uploaded. An exercise added, removed or swapped
  // elsewhere can't be merged into a workout in hand: the page says so and
  // offers a reload.
  const [changedElsewhere, setChangedElsewhere] = useState(false);
  useEffect(() => {
    if (isEditing) return;
    let busy = false;
    let again = false;
    const pull = async () => {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      try {
        const [{ finished, gone, sets: remote, exercises: remoteExercises }, queued] = await Promise.all([
          readSessionSets(session.id),
          getQueuedSets(session.id).catch(() => [] as PendingSetWrite[]),
        ]);
        // Finished elsewhere: this page is done too. Discarded there, it
        // has no page in History to go to.
        if (finished) {
          withNative((api) => api.endWorkoutActivity(gone ? {} : { finished: session.id }));
          router.replace(gone ? "/dashboard" : `/history/${session.id}`);
          return;
        }
        const now = Date.now();
        const pending = new Set(queued.map((w) => w.id));
        const dirty = (id: string) =>
          pending.has(id) ||
          pendingSaves.current.has(id) ||
          pendingDeletes.current.has(id) ||
          failedRef.current.has(id) ||
          now - (touched.current.get(id) ?? 0) < 15_000;
        const byId = new Map(remote.map((r) => [r.id, r]));
        let changed = false;
        const next = ref.current.map((ex) => {
          const known = new Set(ex.sets.map((s) => s.id));
          const incoming = remote
            .filter(
              (r) =>
                r.seId === ex.seId &&
                !known.has(r.id) &&
                !deletedHere.current.has(r.id) &&
                !pendingDeletes.current.has(r.id),
            )
            .sort((a, b) => a.setNumber - b.setNumber);
          let touchedHere = incoming.length > 0;
          const sets: LocalSet[] = [];
          for (const s of ex.sets) {
            const r = byId.get(s.id);
            if (dirty(s.id) || !isLogged(s.reps)) {
              sets.push(s);
            } else if (!r || r.seId !== ex.seId) {
              // Deleted (or moved) elsewhere.
              touchedHere = true;
            } else if (
              r.weightKg !== s.kg ||
              r.reps !== s.reps ||
              r.rpe !== s.rpe ||
              r.isWarmup !== s.isWarmup ||
              r.kind !== s.kind
            ) {
              touchedHere = true;
              sets.push({
                ...s,
                weight: toDisplayWeight(r.weightKg, unit),
                kg: r.weightKg,
                reps: r.reps,
                rpe: r.rpe,
                isWarmup: r.isWarmup,
                kind: r.kind,
              });
            } else {
              sets.push(s);
            }
          }
          if (!touchedHere) return ex;
          changed = true;
          for (const r of incoming) {
            sets.splice(Math.min(r.setNumber - 1, sets.length), 0, {
              id: r.id,
              weight: toDisplayWeight(r.weightKg, unit),
              kg: r.weightKg,
              reps: r.reps,
              rpe: r.rpe,
              isWarmup: r.isWarmup,
              kind: r.kind,
              at: r.at,
            });
          }
          return { ...ex, sets };
        });
        if (changed) {
          ref.current = next;
          setExercises(next);
        }
        const local = new Map(ref.current.map((ex) => [ex.seId, ex.exerciseId]));
        if (
          now - lastStructural.current > 10_000 &&
          (remoteExercises.length !== local.size ||
            remoteExercises.some((e) => local.get(e.id) !== e.exerciseId))
        ) {
          setChangedElsewhere(true);
        }
      } catch {
        // Offline or signed out: the next pull catches up.
      } finally {
        busy = false;
        if (again) {
          again = false;
          void pull();
        }
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void pull();
    };
    document.addEventListener("visibilitychange", onVisible);
    const off = onNative("watchChanged", () => void pull());

    // The database's word that something changed, a beat later so a burst
    // (a whole exercise of sets from Siri) is one pull. This page's own
    // writes come back too: a row it just wrote isn't news, so it doesn't
    // send the page to read the whole workout again after every set.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void pull(), 1200);
    };
    const ownEcho = (row: { id?: unknown } | undefined) => {
      const id = typeof row?.id === "string" ? row.id : null;
      if (!id) return false;
      const now = Date.now();
      return (
        pendingSaves.current.has(id) ||
        pendingDeletes.current.has(id) ||
        deletedHere.current.has(id) ||
        now - (touched.current.get(id) ?? 0) < 15_000
      );
    };
    const onRow = (payload: { new?: { id?: unknown }; old?: { id?: unknown } }) => {
      if (ownEcho(payload.new) || ownEcho(payload.old)) return;
      soon();
    };
    const supabase = createClient();
    const channel = supabase.channel(`hb-logger-${session.id}`);
    for (const table of ["set", "session_exercise"] as const) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `user_id=eq.${session.user_id}` },
        onRow,
      );
    }
    channel.on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "session", filter: `id=eq.${session.id}` },
      soon,
    );
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      off();
      void supabase.removeChannel(channel);
    };
  }, [isEditing, router, session.id, session.user_id, unit]);

  // Sets taken back outside the page ("Undo my last set" to Siri): gone here
  // too, the same as a delete from this page. The app keeps them until taken.
  const dropRemoved = useRef<(ids: string[]) => void>(() => {});
  useEffect(() => {
    dropRemoved.current = (ids) => {
      for (const id of ids) {
        const ex = ref.current.find((e) => e.sets.some((s) => s.id === id));
        if (ex) removeSet(ex.seId, id);
      }
    };
  });
  useEffect(() => {
    if (!isNativeApp() || isEditing) return;
    const take = () =>
      withNative(async (api) => {
        const { setIds } = await api.takeRemovedSets({ sessionId: session.id });
        if (setIds?.length) dropRemoved.current(setIds);
      });
    const onVisible = () => {
      if (document.visibilityState === "visible") take();
    };
    take();
    document.addEventListener("visibilitychange", onVisible);
    const off = onNative("setsRemoved", take);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      off();
    };
  }, [isEditing, session.id]);

  // A workout day just started: Siri learns the routine, and offers the
  // day on the Lock Screen around when it's usually trained.
  useEffect(() => {
    if (isEditing || !session.template_id || Date.now() - startedAt > 10 * 60_000) return;
    const templateId = session.template_id;
    withNative((api) =>
      api.donateWorkoutStart({ sessionId: session.id, templateId, label: session.title ?? "Workout" }),
    );
  }, [isEditing, session.id, session.template_id, session.title, startedAt]);

  // Coming back from a dead connection is the common case (a gym basement),
  // so retry automatically rather than making them find the button.
  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (wasOffline.current) {
      wasOffline.current = false;
      retryFailed();
      resendEndsRef.current();
    }
  }, [online, retryFailed]);

  // A save that didn't land while the phone says it's online (a connection
  // that dropped mid-request, a signal that came and went) tries again by
  // itself, a little later each time, and as soon as the app is back in
  // front: the lifter shouldn't have to find a button between sets.
  const hasFailed = failed.size > 0;
  useEffect(() => {
    if (!hasFailed || !online) return;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      timer = setTimeout(() => {
        if (document.visibilityState === "visible") retryFailed();
        attempt += 1;
        schedule();
      }, RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]);
    };
    schedule();
    const onVisible = () => {
      if (document.visibilityState === "visible") retryFailed();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [hasFailed, online, retryFailed]);

  // Flush debounced saves when the tab is hidden/closed/unmounted.
  useEffect(() => {
    const flush = () => {
      for (const [setId, seId] of pendingSaves.current) {
        const t = timers.current.get(setId);
        if (t) clearTimeout(t);
        const ex = ref.current.find((e) => e.seId === seId);
        const idx = ex?.sets.findIndex((s) => s.id === setId) ?? -1;
        if (ex && idx >= 0) void persist(seId, ex.sets[idx], idx + 1);
      }
      pendingSaves.current.clear();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [persist]);

  useEffect(
    () => () => {
      if (bannerTimer.current) clearTimeout(bannerTimer.current);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const showNotice = useCallback((message: string) => {
    haptic("error");
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 6000);
  }, []);

  /**
   * Structural changes (adding, swapping or removing a movement, finishing)
   * need the server; only set values queue on the device. Say so up front
   * rather than failing after a network timeout.
   */
  function needsConnection(what: string): boolean {
    if (navigator.onLine) return false;
    showNotice(
      `You're offline. ${what} needs a connection. Sets you log still save on this device.`,
    );
    return true;
  }

  // The workout's minutes, for what reads them here (the duration to save,
  // the stale cutoff). Checked once a second but kept, so the page only
  // re-renders when the minute (or staleness) changes: re-rendering the
  // whole logger every second made typing a set stutter. The seconds on
  // screen tick in LiveClock alone.
  useEffect(() => {
    if (isEditing) return;
    const tick = () => {
      const now = Date.now() - startedAt;
      setElapsed((prev) =>
        Math.round(prev / 60_000) === Math.round(now / 60_000) &&
        prev <= STALE_CLOCK_MS === now <= STALE_CLOCK_MS
          ? prev
          : now,
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt, isEditing]);

  // Evaluate a just-committed working set against the running PR and the
  // lift's level. A set that takes the lift up a level says so; otherwise the
  // New best callout fires only when it beats the prior all-time best
  // (heaviest load, else best est. 1RM). Both fold the set into the running
  // figures, so an equal or lighter follow-up set doesn't fire again.
  const checkPR = useCallback(
    (exerciseId: string, name: string, set: LocalSet) => {
      if (set.isWarmup) return;
      const reps = Number(set.reps ?? 0);
      const wDisp = Number(set.weight ?? 0);
      if (!(reps > 0)) return;
      const ring = () => {
        // A short buzz: the Taptic Engine in the iOS app, vibration on Android.
        haptic("record");
        if (bannerTimer.current) clearTimeout(bannerTimer.current);
        bannerTimer.current = setTimeout(() => setBanner(null), 2600);
      };

      // Weighed once it's done, so saved here as completed.
      uncompleted.current?.delete(set.id);
      // A level: pull-ups and dips count at bodyweight too, so before the
      // weight check below. Up from the best of where the lift stood and
      // every other set of it in this workout.
      let reached: { level: LevelKey; from: LevelKey } | null = null;
      const baseline = levels?.lifts[exerciseId]?.score;
      const after = levelOf(exerciseId, set);
      if (baseline != null && after != null) {
        let before = baseline;
        for (const e of ref.current) {
          if (e.exerciseId !== exerciseId) continue;
          for (const other of e.sets) {
            if (other.id === set.id) continue;
            const score = levelOf(exerciseId, other);
            if (score != null && score > before) before = score;
          }
        }
        const level = levelUp(before, after);
        if (level && announced.current.get(set.id) !== level) {
          announced.current.set(set.id, level);
          reached = { level, from: levelAt(before) };
        }
      }
      if (reached) {
        const { level, from } = reached;
        const value = isBodyweightLift(name)
          ? wDisp === 0
            ? `Bodyweight × ${reps}`
            : `${wDisp > 0 ? "+" : "−"}${trimNum(Math.abs(wDisp))} ${unit} × ${reps}`
          : `${trimNum(wDisp)} ${unit} × ${reps}`;
        setBanner({ word: LEVEL_NAMES[level], name, label: `Up from ${LEVEL_NAMES[from]}`, value });
      }
      if (!(wDisp > 0)) {
        if (reached) ring();
        return;
      }

      const wKg = storedKg(set, unit);
      const e1rm = wKg * (1 + reps / 30);
      const cur = prBest.current?.get(exerciseId) ?? {
        weight: 0,
        est1rm: 0,
        hadHistory: false,
      };

      let kind: "weight" | "e1rm" | null = null;
      if (cur.hadHistory) {
        if (wKg > cur.weight + 0.01) kind = "weight";
        else if (e1rm > cur.est1rm + 0.01) kind = "e1rm";
      }

      prBest.current?.set(exerciseId, {
        weight: Math.max(cur.weight, wKg),
        est1rm: Math.max(cur.est1rm, e1rm),
        hadHistory: cur.hadHistory,
      });

      if (kind) setPrSets((prev) => new Set(prev).add(set.id));
      // A level up says more than the record it usually also is.
      if (kind && !reached) {
        setBanner(
          kind === "weight"
            ? { word: "New best", name, label: "New heaviest", value: `${trimNum(wDisp)} ${unit} × ${reps}` }
            : {
                word: "New best",
                name,
                label: "New best estimated 1RM",
                value: `${Math.round(toDisplayWeight(e1rm, unit))} ${unit}`,
              },
        );
      }
      if (kind || reached) ring();
    },
    [unit, levels, levelOf],
  );

  // Sets logged or changed since they were last held against the bests. A
  // set counts for a New best once it's done (the next set added, another one
  // opened, the exercise closed, the workout finished), not while its numbers
  // are still being typed in: 1 on the way to 100 kg isn't a record, and
  // neither is 100 kg on the way to 10.
  const unweighed = useRef(new Map<string, string>());
  const weighSets = useCallback(() => {
    for (const [setId, seId] of unweighed.current) {
      unweighed.current.delete(setId);
      const ex = ref.current.find((e) => e.seId === seId);
      const set = ex?.sets.find((s) => s.id === setId);
      if (ex && set && isLogged(set.reps)) checkPR(ex.exerciseId, ex.name, set);
    }
  }, [checkPR]);

  function scheduleSave(seId: string, setId: string) {
    const existing = timers.current.get(setId);
    if (existing) clearTimeout(existing);
    pendingSaves.current.set(setId, seId);
    timers.current.set(
      setId,
      setTimeout(() => {
        pendingSaves.current.delete(setId);
        const ex = ref.current.find((e) => e.seId === seId);
        if (!ex) return;
        const idx = ex.sets.findIndex((s) => s.id === setId);
        if (idx < 0) return;
        void persist(seId, ex.sets[idx], idx + 1);
      }, 500),
    );
  }

  function updateSet(seId: string, setId: string, patch: Partial<LocalSet>) {
    const next = ref.current.map((ex) =>
      ex.seId !== seId
        ? ex
        : {
            ...ex,
            sets: ex.sets.map((s) =>
              s.id === setId ? { ...s, ...patch } : s,
            ),
          },
    );
    ref.current = next;
    setExercises(next);
    unweighed.current.set(setId, seId);
    const exercise = next.find((ex) => ex.seId === seId);
    const setIndex = exercise?.sets.findIndex((set) => set.id === setId) ?? -1;
    if (exercise && setIndex >= 0 && isLogged(exercise.sets[setIndex].reps)) {
      nextOp(setId);
      onServer.current.add(setId);
      void queueSet(
        toQueuedWrite(seId, exercise.sets[setIndex], setIndex + 1),
      ).catch(() => undefined);
    } else if (onServer.current.has(setId)) {
      // Cleared back to a draft: the device's copy becomes a delete at once,
      // so a reload (or the outbox) can't bring the old reps back before the
      // debounced delete below goes.
      void queueSet(tombstoneOf(seId, setId)).catch(() => undefined);
    }
    scheduleSave(seId, setId);
  }

  /** The exercises as the shared next-set rules see them (next-set.ts). */
  function planOf(list: LocalExercise[]): (PlanExercise & { ex: LocalExercise })[] {
    return list.map((ex) => ({
      ex,
      id: ex.seId,
      targetSets: targets[ex.seId]?.sets ?? null,
      superset: ex.superset,
      sets: ex.sets.map((s, i) => ({
        n: i + 1,
        weight: Number(s.weight) || 0,
        reps: Number(s.reps) || 0,
        warmup: s.isWarmup,
        kind: s.kind,
      })),
      last: (lastFor(ex.exerciseId)?.sets ?? []).map((s) => ({
        weight: toDisplayWeight(s.weight_kg, unit),
        reps: s.reps,
      })),
      target: targetFor(ex),
    }));
  }

  // The panel's Log set: the set "+ set" adds (same again), in one tap. A
  // second tap within a moment is the same tap, not another set.
  const lastBarLog = useRef(0);
  const [barSaid, setBarSaid] = useState("");
  function logFromBar(seId: string) {
    const now = Date.now();
    if (now - lastBarLog.current < 700) return;
    lastBarLog.current = now;
    const ex = ref.current.find((e) => e.seId === seId);
    const plan = ex ? planOf([ex])[0] : null;
    const same = plan ? sameAgain(plan) : null;
    addSet(seId);
    if (ex && same) {
      const n = ex.sets.filter((s) => isStraight(counted(s))).length + 1;
      setBarSaid(`Set ${n} logged, ${nextSetLabel(same.weight, same.reps, unit)}.`);
    }
  }
  const [showDone, setShowDone] = useState(isEditing);

  function addSet(seId: string) {
    const ex = ref.current.find((e) => e.seId === seId);
    if (!ex) return;
    // A new set means the one before is done: that's when it counts.
    weighSets();
    // As "same again" (next-set.ts): the last straight set, else today's
    // target, else the same set last time. A warm-up's or a drop set's
    // numbers are never the next working set's.
    const straight = ex.sets.filter((s) => isStraight(counted(s)));
    const prev = straight.at(-1);
    const pastSets = lastFor(ex.exerciseId)?.sets;
    const last = pastSets?.[straight.length] ?? pastSets?.at(-1);
    const target = prev ? null : targetFor(ex);
    const seed: LocalSet = {
      id: crypto.randomUUID(),
      weight: prev
        ? prev.weight
        : target
          ? target.weight
          : last
            ? toDisplayWeight(last.weight_kg, unit)
            : null,
      reps: prev ? prev.reps : target ? target.reps : (last?.reps ?? null),
      rpe: null,
      isWarmup: false,
      kind: null,
      loggedAt: Date.now(),
    };
    // A set added to an exercise ended early picks it back up.
    if (endedHere.has(seId)) resumeExercise(seId);
    const nextNumber = ex.sets.length + 1;
    // `ref.current` is also synced from an effect, which lands a commit behind.
    // Advance it here as well so two "+ set" taps inside the same frame can't
    // both read the old array and write two sets with the same set_number.
    const next = ref.current.map((e) =>
      e.seId === seId ? { ...e, sets: [...e.sets, seed] } : e,
    );
    ref.current = next;
    setExercises(next);
    setFlashId(seed.id);
    unweighed.current.set(seed.id, seId);
    void persist(seId, seed, nextNumber);
    // In a superset, straight on to the partner still behind on the round;
    // the rest comes after the round.
    const after = planOf(next);
    const upNext = exerciseForNextSet(after, endedHere);
    if (!restsAfter(after, seId, endedHere)) {
      haptic("tap");
      if (upNext && activeSeId === seId) setActiveSeId(upNext.id);
      return;
    }
    // A superset's round done: its first exercise is ready while you rest.
    const slot = supersetSlots(next, (e) => e.superset)[next.findIndex((e) => e.seId === seId)];
    if (slot && upNext && upNext.id !== seId && activeSeId === seId) {
      const index = next.findIndex((e) => e.seId === upNext.id);
      if (slot.members.includes(index)) setActiveSeId(upNext.id);
    }
    // A set just landed: that's when the rest starts, as in any gym app.
    // The template's rest for this exercise, else the lifter's usual.
    if (!isEditing && rest.auto) rest.start(targets[seId]?.rest ?? undefined);
    else haptic("tap");
  }

  // A drop set: the set before's reps at about a fifth less weight, rounded
  // to the plates, straight after it with no rest.
  function addDropSet(seId: string) {
    const ex = ref.current.find((e) => e.seId === seId);
    const prev = ex?.sets[ex.sets.length - 1];
    if (!ex || !prev || prev.isWarmup) return;
    const weight = Number(prev.weight) || 0;
    const set: LocalSet = {
      id: crypto.randomUUID(),
      weight: Math.max(0, Math.round((weight * 0.8) / weightStep) * weightStep),
      reps: prev.reps,
      rpe: null,
      isWarmup: false,
      kind: "drop",
      loggedAt: Date.now(),
    };
    weighSets();
    const next = ref.current.map((e) => (e.seId === seId ? { ...e, sets: [...e.sets, set] } : e));
    ref.current = next;
    setExercises(next);
    setFlashId(set.id);
    unweighed.current.set(set.id, seId);
    void persist(seId, set, ex.sets.length + 1);
    haptic("tap");
  }

  // Links an exercise with the one after it in a superset, or takes it out.
  function linkSuperset(seId: string, link: boolean) {
    if (needsConnection(link ? "Making a superset" : "Changing a superset")) return;
    startNav(async () => {
      let changes: Awaited<ReturnType<typeof setSessionSuperset>>;
      try {
        changes = await setSessionSuperset({ sessionExerciseId: seId, link });
      } catch {
        showNotice("Couldn't change the superset. Check your connection and try again.");
        return;
      }
      const byId = new Map(changes.map((c) => [c.id, c.superset]));
      const next = ref.current.map((e) => (byId.has(e.seId) ? { ...e, superset: byId.get(e.seId) ?? null } : e));
      ref.current = next;
      setExercises(next);
      if (link) {
        setLinkedId(seId);
        haptic("tap");
      }
    });
  }

  // Sets said in words ("Say it"), each with its own numbers, added as
  // "+ set" adds one; then the one rest, after the last of them.
  function logSpokenSets(spoken: SpokenSet[]) {
    let next = ref.current;
    const added: { seId: string; set: LocalSet }[] = [];
    for (const s of spoken) {
      if (!next.some((e) => e.seId === s.exerciseId)) continue;
      const set: LocalSet = {
        id: crypto.randomUUID(),
        weight: s.weight,
        reps: s.reps,
        rpe: s.rpe,
        isWarmup: s.warmup,
        kind: null,
      };
      next = next.map((e) =>
        e.seId === s.exerciseId ? { ...e, sets: [...e.sets, set] } : e,
      );
      added.push({ seId: s.exerciseId, set });
    }
    const last = added[added.length - 1];
    if (!last) return;
    ref.current = next;
    setExercises(next);
    for (const { seId, set } of added) {
      const ex = next.find((e) => e.seId === seId);
      if (!ex) continue;
      void persist(seId, set, ex.sets.findIndex((x) => x.id === set.id) + 1);
      checkPR(ex.exerciseId, ex.name, set);
    }
    setFlashId(last.set.id);
    if (!isEditing && rest.auto && !last.set.isWarmup) rest.start(targets[last.seId]?.rest ?? undefined);
    else haptic("tap");
  }

  function removeSet(seId: string, setId: string) {
    deletedHere.current.add(setId);
    // Cancel any debounced save still queued for the row being deleted, so it
    // can't resurrect the set after the delete lands.
    const queued = timers.current.get(setId);
    if (queued) clearTimeout(queued);
    timers.current.delete(setId);
    pendingSaves.current.delete(setId);
    // A failed save of this row is moot now; the delete (below) tracks its own
    // failure, so the warning only stays up if the delete itself doesn't land.
    clearFailed(setId);
    void persistDelete(seId, setId);
    // A record it set goes with it: the finish counts what's still there.
    setPrSets((prev) => {
      if (!prev.has(setId)) return prev;
      const kept = new Set(prev);
      kept.delete(setId);
      return kept;
    });

    // Renumber the survivors after it. Computed out here, not inside the
    // state updater: updaters must be pure, and React may invoke them more
    // than once per commit: which would fire duplicate writes for every
    // remaining set. The ones before it keep their numbers, so aren't saved.
    const removedAt = ref.current.find((ex) => ex.seId === seId)?.sets.findIndex((s) => s.id === setId) ?? 0;
    const next = ref.current.map((ex) =>
      ex.seId === seId
        ? { ...ex, sets: ex.sets.filter((s) => s.id !== setId) }
        : ex,
    );
    ref.current = next;
    setExercises(next);
    const target = next.find((e) => e.seId === seId);
    target?.sets.forEach((s, i) => {
      if (i >= removedAt) void persist(seId, s, i + 1);
    });
  }

  function addExercise(exerciseId: string) {
    const meta = exerciseLibrary.find((e) => e.id === exerciseId);
    if (!meta) return;
    if (needsConnection("Adding a movement")) return;
    startNav(async () => {
      // Caught here: a throw inside a transition goes to the error boundary,
      // which would replace the whole logger mid-workout.
      let added: Awaited<ReturnType<typeof addSessionExercise>>;
      try {
        lastStructural.current = Date.now();
        added = await addSessionExercise({ sessionId: session.id, exerciseId });
        lastStructural.current = Date.now();
      } catch {
        showNotice(`Couldn't add ${meta.name}. Check your connection and try again.`);
        return;
      }
      const { id, lastPerformance } = added;
      if (lastPerformance) {
        setAddedLast((prev) => ({ ...prev, [exerciseId]: lastPerformance }));
      }
      const next = [
        ...ref.current,
        {
          seId: id,
          exerciseId,
          name: meta.name,
          primaryMuscle: meta.primary_muscle,
          note: null,
          superset: null,
          sets: [],
        },
      ];
      ref.current = next;
      setExercises(next);
      // Mark it as bonus "Advance" work and jump straight into logging it.
      setAdvanceIds((prev) => new Set(prev).add(id));
      setActiveSeId(id);
    });
  }

  function removeExercise(seId: string) {
    if (needsConnection("Removing a movement")) return;
    const index = ref.current.findIndex((e) => e.seId === seId);
    const removed = ref.current[index];
    if (!removed) return;
    const wasCompleted = completed.has(seId);
    // Hold its pending saves: if the removal lands they'd be writing to a row
    // that's gone; if it fails they're re-armed below.
    const heldSaves = removed.sets
      .map((s) => s.id)
      .filter((id) => pendingSaves.current.has(id));
    for (const id of heldSaves) {
      const t = timers.current.get(id);
      if (t) clearTimeout(t);
      timers.current.delete(id);
      pendingSaves.current.delete(id);
    }

    const next = ref.current.filter((e) => e.seId !== seId);
    ref.current = next;
    setExercises(next);
    setCompleted((prev) => {
      const without = new Set(prev);
      without.delete(seId);
      return without;
    });
    setActiveSeId((cur) => (cur === seId ? null : cur));

    lastStructural.current = Date.now();
    removeSessionExercise({ id: seId })
      .then(() => {
        // Its sets went with it (cascade), so their device copies and any
        // "didn't save" flags have nothing left to sync.
        for (const s of removed.sets) {
          void removeQueuedSet(s.id).catch(() => undefined);
          pendingDeletes.current.delete(s.id);
          clearFailed(s.id);
        }
      })
      .catch(() => {
        const restored = [...ref.current];
        restored.splice(Math.min(index, restored.length), 0, removed);
        ref.current = restored;
        setExercises(restored);
        if (wasCompleted) setCompleted((prev) => new Set(prev).add(seId));
        for (const id of heldSaves) scheduleSave(seId, id);
        showNotice(
          `Couldn't remove ${removed.name}, so it's back in the queue. Try again with a connection.`,
        );
      });
  }

  // For this workout only: the template is changed on the Templates page.
  // Before any set it's the same row with a new movement; with sets logged,
  // those stay where they were done, and the new movement comes in after.
  function swap(seId: string, newExerciseId: string) {
    const meta = exerciseLibrary.find((e) => e.id === newExerciseId);
    if (!meta) return;
    if (needsConnection("Swapping a movement")) return;
    const before = ref.current.find((e) => e.seId === seId);
    if (!before) return;
    const hasSets = before.sets.some((s) => isLogged(s.reps));
    const relabel = (exerciseId: string, name: string, primaryMuscle: Muscle) => {
      const next = ref.current.map((e) =>
        e.seId === seId ? { ...e, exerciseId, name, primaryMuscle } : e,
      );
      ref.current = next;
      setExercises(next);
    };

    // Nothing logged yet: shown at once, put back if the server says no.
    if (!hasSets) relabel(newExerciseId, meta.name, meta.primary_muscle);
    startNav(async () => {
      // The server swaps a movement with no stored sets in place, so a set
      // logged here that it doesn't have yet would land on the new movement
      // when it's sent. Its sets go first; if one can't, nothing is swapped.
      // (Each is sent again, an upsert, after anything already on its way.)
      if (hasSets) {
        const sets = ref.current.find((e) => e.seId === seId)?.sets ?? [];
        const saved = await Promise.all(
          sets.map((s, i) => {
            if (!isLogged(s.reps)) return true;
            const timer = timers.current.get(s.id);
            if (timer) clearTimeout(timer);
            timers.current.delete(s.id);
            pendingSaves.current.delete(s.id);
            return persist(seId, s, i + 1);
          }),
        );
        if (!saved.every(Boolean)) {
          showNotice(`Your sets on ${before.name} haven't saved yet, so it's not swapped. Try again once they have.`);
          return;
        }
      }
      let swapped: Awaited<ReturnType<typeof swapSessionExercise>>;
      try {
        lastStructural.current = Date.now();
        swapped = await swapSessionExercise({ sessionExerciseId: seId, newExerciseId });
        lastStructural.current = Date.now();
      } catch {
        if (!hasSets) relabel(before.exerciseId, before.name, before.primaryMuscle);
        showNotice(`Couldn't swap to ${meta.name}. Check your connection and try again.`);
        return;
      }
      if (swapped.lastPerformance) {
        setAddedLast((prev) => ({ ...prev, [newExerciseId]: swapped.lastPerformance! }));
      }
      if (!swapped.split) return;
      // The old movement keeps its sets and ends here; the new one follows it.
      const index = ref.current.findIndex((e) => e.seId === seId);
      const old = ref.current[index];
      if (!old) return;
      const next = [
        ...ref.current.slice(0, index + 1),
        {
          seId: swapped.id,
          exerciseId: newExerciseId,
          name: meta.name,
          primaryMuscle: meta.primary_muscle,
          note: old.note,
          superset: old.superset,
          sets: [],
        },
        ...ref.current.slice(index + 1),
      ];
      ref.current = next;
      setExercises(next);
      // The replaced movement's prescription as the page has it (the
      // session's own, or one carried here already), not only a carried one.
      const carried = targets[seId];
      if (carried) setTargets((prev) => ({ ...prev, [swapped.id]: carried }));
      setCompleted((prev) => new Set(prev).add(seId));
      setEndedHere((prev) => new Set(prev).add(seId));
      setActiveSeId(swapped.id);
    });
  }

  // "Done with this one" is kept with the workout, so a reload, the watch
  // and Siri move on from it too. Saved quietly: offline, the page still
  // moves on, and it's sent again once the connection's back.
  function sendEnded(seId: string, ended: boolean): Promise<boolean> {
    pendingEnds.current.set(seId, ended);
    storeEnds();
    touched.current.set(seId, Date.now());
    return setEndedNow(seId, ended)
      .then(() => {
        // Only if nothing newer was asked for meanwhile.
        if (pendingEnds.current.get(seId) === ended) {
          pendingEnds.current.delete(seId);
          storeEnds();
        }
        return true;
      })
      .catch(() => false);
  }
  const resending = useRef(false);
  function resendEnds(): Promise<boolean> {
    if (isEditing || pendingEnds.current.size === 0 || resending.current) return Promise.resolve(true);
    resending.current = true;
    return Promise.all([...pendingEnds.current].map(([seId, ended]) => sendEnded(seId, ended)))
      .then((sent) => sent.every(Boolean))
      .finally(() => {
        resending.current = false;
      });
  }
  useEffect(() => {
    resendEndsRef.current = () => void resendEnds();
  });
  // Owed from an earlier visit (the page reloaded, or left, before it went).
  useEffect(() => {
    if (isEditing) return;
    try {
      const saved = JSON.parse(window.localStorage.getItem(endsKey) ?? "[]") as [string, boolean][];
      for (const [seId, ended] of saved) {
        if (!pendingEnds.current.has(seId)) pendingEnds.current.set(seId, ended);
      }
    } catch {
      // Nothing readable kept.
    }
    resendEndsRef.current();
  }, [endsKey, isEditing]);

  function endExercise(seId: string) {
    weighSets();
    setCompleted((prev) => new Set(prev).add(seId));
    setEndedHere((prev) => new Set(prev).add(seId));
    setActiveSeId(null);
    if (!isEditing) sendEnded(seId, true);
  }

  function resumeExercise(seId: string) {
    setEndedHere((prev) => {
      const next = new Set(prev);
      next.delete(seId);
      return next;
    });
    if (!isEditing) sendEnded(seId, false);
  }

  /**
   * In the iOS app, with Apple Health sync on: the finished session becomes a
   * strength-training workout. Only live sessions, and only with a known
   * length: the typed duration, or the clock while it was still running.
   */
  function saveToHealth(minutes: number | null, endedAt: number | null) {
    if (isEditing || savedToHealth.current || !healthSyncOn()) return;
    if (!minutes || minutes <= 0) return;
    savedToHealth.current = true;
    const typed = duration;
    // The session's average RPE is its Effort rating in the Fitness app.
    const rpes = exercises
      .flatMap((e) => e.sets)
      .filter((s) => work(s) && s.rpe != null)
      .map((s) => Number(s.rpe));
    const effort = rpes.length
      ? Math.min(10, Math.max(1, Math.round(rpes.reduce((a, b) => a + b, 0) / rpes.length)))
      : undefined;
    // Saved only once Health says so; one it didn't take is kept on the
    // phone and offered again when the app comes forward (health-retry.ts).
    withNative((api) =>
      saveToHealthOrKeep(api, {
        start: startedAt,
        end: typed != null ? startedAt + typed * 60_000 : (endedAt ?? Date.now()),
        sessionId: session.id,
        effort,
      }).then((saved) => {
        if (!saved) savedToHealth.current = false;
      }),
    );
  }

  /**
   * Every save still waiting (a debounced edit) goes now, and every upload
   * under way is waited for. Resolves to whether the server has them all.
   */
  async function flushSaves(): Promise<boolean> {
    const now: Promise<boolean>[] = [];
    for (const [setId, seId] of pendingSaves.current) {
      const timer = timers.current.get(setId);
      if (timer) clearTimeout(timer);
      timers.current.delete(setId);
      const ex = ref.current.find((e) => e.seId === seId);
      const idx = ex?.sets.findIndex((s) => s.id === setId) ?? -1;
      if (ex && idx >= 0) now.push(persist(seId, ex.sets[idx], idx + 1));
    }
    pendingSaves.current.clear();
    weighSets();
    // "Done with this one" still owed goes too, best effort: once the
    // workout's finished, which exercises were ended no longer matters.
    const [results] = await Promise.all([Promise.all([...uploads.current, ...now]), resendEnds()]);
    return results.every(Boolean) && failedRef.current.size === 0;
  }

  /**
   * Returns whether finishing actually started (the slider resets if not).
   * The order matters: every set saved, then the server marks the workout
   * finished, and only then the finish screen, the haptic and Apple Health. A
   * finish that fails leaves the workout as it was, with nothing celebrated
   * and nothing in Health.
   */
  /** When the last set was done (epoch ms), or null with none logged. */
  function lastSetAt(): number | null {
    let latest: number | null = null;
    for (const e of exercises) {
      for (const st of e.sets) {
        const at = st.loggedAt ?? st.at;
        if (isLogged(st.reps) && at && (latest === null || at > latest)) latest = at;
      }
    }
    return latest;
  }

  /**
   * `endedAt`: when the workout ended, if not now (the last set), once the
   * lifter's been asked; null for now; undefined when not yet asked.
   */
  /**
   * Finishes the workout; false when it didn't start (nothing logged, a set
   * unsaved, the late-finish question asked). `settle` hears when the server
   * has the finish (or that it failed), so the slider says "Finished" only
   * then, not while the request is still on its way.
   */
  function finish(
    force = false,
    endedAt?: number | null,
    settle?: { resolve: () => void; reject: (reason: unknown) => void },
  ): boolean {
    // Finishing discards the page, so unsaved sets would be gone for good.
    // Retry once and make them confirm rather than losing work silently.
    if (!force && failed.size > 0) {
      retryFailed();
      setConfirmFinish(true);
      return false;
    }
    // Nothing logged means nothing to finish: it would land in History as an
    // empty bout. A mistaken start is discarded instead (a past workout
    // logged afterwards too).
    if (!exercises.some((e) => e.sets.some((s) => isLogged(s.reps)))) {
      showNotice(
        isEditing
          ? "Nothing's logged yet. Log a set to save it, or discard the workout."
          : "Nothing's logged yet. Log a set to finish, or discard the workout.",
      );
      return false;
    }
    if (needsConnection("Finishing the session")) return false;
    // Long after the last set (the phone pocketed, a workout left open), ask
    // whether it ended then, so the clock doesn't count the time since. A
    // duration typed by hand says it already.
    if (!isEditing && endedAt === undefined && duration == null) {
      const last = lastSetAt();
      if (last !== null && Date.now() - last > LATE_FINISH_MS) {
        setConfirmFinish(false);
        setEndAsk({ at: last, force });
        return false;
      }
    }
    setConfirmFinish(false);
    setFinishing(true);
    const failedFinish = (message: string) => {
      setFinishing(false);
      setEndAsk(null);
      setSlideKey((k) => k + 1);
      showNotice(message);
    };
    // Ended at the last set: the time is up to it, not to now.
    const minutes =
      duration ?? (endedAt ? Math.max(1, Math.round((endedAt - startedAt) / 60_000)) : autoDuration);
    startNav(async () => {
      const saved = await flushSaves();
      if (!saved && !force) {
        setConfirmFinish(true);
        failedFinish("A set didn't save, so the workout isn't finished yet. Retry it, or finish without it.");
        settle?.reject(new Error("unsaved sets"));
        return;
      }
      try {
        // Auto-record the live clock unless a duration was typed by hand.
        await sendAgainIfDropped(() =>
          finishSession({
            sessionId: session.id,
            durationMin: minutes,
            finishedAt: endedAt ?? null,
            navigate: false,
          }),
        );
      } catch (err) {
        unstable_rethrow(err);
        reportProblem("finish-failed");
        failedFinish("Couldn't finish the session. Your sets are safe; try again in a moment.");
        settle?.reject(err);
        return;
      }
      settle?.resolve();
      rest.skip();
      pendingEnds.current.clear();
      storeEnds();
      // The time it took, to the second, for the finish screen.
      if (!isEditing) setElapsed(Date.now() - startedAt);
      // Finished with a change that didn't reach the server: count what the
      // server kept. A failed save shows the set as last accepted (or not at
      // all); a failed delete leaves the set the server still has.
      const lost = new Set(failedRef.current);
      if (lost.size > 0) {
        const kept = confirmed.current;
        // A delete that failed for a set no longer on the page (a row
        // removed): the server still has it. One still on the page (its reps
        // cleared) is already swapped for its accepted copy above.
        const onPage = new Set(ref.current.flatMap((e) => e.sets.map((st) => st.id)));
        const undeleted = [...pendingDeletes.current].filter(
          ([id]) => lost.has(id) && kept?.has(id) && !onPage.has(id),
        );
        setFinishedAs({
          lost,
          exercises: ref.current.map((e) => ({
            ...e,
            sets: [
              ...e.sets.flatMap((st) => {
                if (!lost.has(st.id)) return [st];
                const was = kept?.get(st.id);
                return was ? [was] : [];
              }),
              ...undeleted.filter(([, seId]) => seId === e.seId).map(([id]) => kept!.get(id)!),
            ],
          })),
        });
      }
      setVictory(isEditing ? "saved" : "done");
      haptic("success");
      saveToHealth(minutes, endedAt ?? null);
      await new Promise((resolve) => setTimeout(resolve, 1700));
      router.replace(`/history/${session.id}`);
    });
    return true;
  }

  /** Abandon the workout: the session and every set in it are deleted. */
  function discard() {
    if (needsConnection("Discarding the workout")) return;
    setDiscarding(true);
    rest.skip();
    startNav(async () => {
      try {
        await discardSession({ id: session.id });
        router.replace(isEditing ? "/history" : "/dashboard");
      } catch {
        setDiscarding(false);
        setConfirmDiscard(false);
        showNotice("Couldn't discard the workout. Try again in a moment.");
      }
    });
  }

  const { sets: totalSets, volume: totalForce } = workTotals(exercises);
  // The nav's count of this workout's sets (the sidebar, and the phone's
  // resume banner on the next page) is this one: saves don't reach the layout.
  useReportLiveSets(session.id, totalSets, !isEditing);

  const plans = planOf(exercises);
  // A lift is done here once it's ended, or its planned sets are all in (the
  // watch moves on then too; another set is still a tap on its line away).
  const finishedHere = (ex: LocalExercise) => {
    if (completed.has(ex.seId)) return true;
    const plan = plans.find((p) => p.id === ex.seId);
    return plan ? metTarget(plan, endedHere) : false;
  };
  // The lift the page leads with: the one the next set belongs to (the
  // watch's and the Lock Screen's rule), else the first not done.
  const onBar = (() => {
    const next = exerciseForNextSet(plans, endedHere)?.ex ?? null;
    if (next && !finishedHere(next)) return next;
    return exercises.find((ex) => !finishedHere(ex)) ?? null;
  })();

  const active = exercises.find((e) => e.seId === activeSeId) ?? null;
  // The exercise the sheet shows: the open one, and after it's closed the one
  // it was showing, so the sheet slides away (Sheet's exit) instead of being
  // pulled out of the page at once. `n` counts openings, so each one starts
  // a fresh sheet. Updated only when the sheet opens or closes, never per set.
  const [sheet, setSheet] = useState<{ id: string; n: number; open: boolean } | null>(null);
  if (activeSeId !== null && (sheet?.id !== activeSeId || !sheet.open)) {
    setSheet({ id: activeSeId, n: (sheet?.n ?? 0) + 1, open: true });
  } else if (activeSeId === null && sheet?.open) {
    setSheet({ ...sheet, open: false });
  }
  const sheetEx = sheet ? (exercises.find((e) => e.seId === sheet.id) ?? null) : null;
  const doneCount = exercises.filter((e) => completed.has(e.seId)).length;
  // One observation about this workout, from its numbers, or nothing.
  const coach = (() => {
    if (isEditing) return null;
    const on = onBar;
    const target = on && on.sets.length === 0 ? targetFor(on) : null;
    const best = on ? prBest.current?.get(on.exerciseId) : undefined;
    // After three weeks or more without a workout, its targets start lighter.
    const gap = lastWorkoutDate ? daysBetween(lastWorkoutDate, session.date) : null;
    const breakWeeks =
      gap !== null && gap >= BREAK_DAYS && exercises.some((e) => targetFor(e)?.change === "back")
        ? Math.floor(gap / 7)
        : null;
    return coachLine({
      exercises: exercises.length,
      done: doneCount,
      records: prSets.size,
      breakWeeks,
      next:
        on && target && best?.hadHistory
          ? {
              name: on.name,
              targetWeight: target.weight,
              targetWeightKg: fromDisplayWeight(target.weight, unit),
              targetReps: target.reps,
              bestEst1rm: best.est1rm,
            }
          : null,
      unit,
    });
  })();
  // What's up next, for the Lock Screen and the rest alert: the exercise
  // open on screen, else the lift on the bar (the page's lead panel), so
  // the Lock Screen's Log Set and the page's log the same set. With every
  // lift done there's none, and no set to offer.
  const slots = supersetSlots(exercises, (e) => e.superset);
  const current = active ?? onBar;
  // "Say it" matches what's said against these, and fills in what isn't.
  const spokenExercises: SpokenExercise[] = plans.map((p) => ({
    id: p.id,
    name: p.ex.name,
    same: sameAgain(p),
  }));
  const spokenCurrent = current?.seId ?? null;
  // The set "+ set" would add to it (copy-forward), for the Lock Screen's
  // Log Set button to log as shown.
  const nextSet = (() => {
    if (!current || isEditing) return undefined;
    const plan = plans.find((p) => p.id === current.seId);
    const same = plan ? sameAgain(plan) : null;
    if (!same || !isLogged(same.reps)) return undefined;
    return {
      sessionExerciseId: current.seId,
      weight: same.weight,
      reps: same.reps,
      label: nextSetLabel(same.weight, same.reps, unit),
    };
  })();

  // Declared after the queue it labels its alert with; functions above that
  // use it only run on events, after this render.
  const rest = useRestTimer({ sessionId: session.id, label: current?.name });

  // The workout on the Lock Screen and in the Dynamic Island (iOS app). The
  // whole state goes over on every change, debounced; the clock and the rest
  // countdown are dates the system draws from. It outlives this page, since
  // the workout goes on while you look at another tab, and ends when the
  // session is finished (or found abandoned; see WorkoutActivitySync).
  const currentDone = current ? current.sets.filter(work).length : 0;
  const activityState = JSON.stringify({
    sessionId: session.id,
    startedAt,
    title,
    exercise: current?.name,
    detail: current
      ? currentDone > 0
        ? `${currentDone} ${currentDone === 1 ? "set" : "sets"} done`
        : `Exercise ${exercises.indexOf(current) + 1} of ${exercises.length}`
      : undefined,
    sets: totalSets,
    volume: `${Math.round(totalForce).toLocaleString("en-US")} ${unit}`,
    restEndsAt: rest.endsAt ?? undefined,
    restTotal: rest.endsAt !== null ? rest.total : undefined,
    next: nextSet,
  } satisfies WorkoutActivityState);
  const activityEnded = finishing || discarding || victory !== null;
  useEffect(() => {
    if (isEditing) return;
    if (activityEnded || Date.now() - startedAt > STALE_CLOCK_MS) {
      withNative((api) => api.endWorkoutActivity(activityEnded ? { finished: session.id } : {}));
      return;
    }
    const id = window.setTimeout(
      () => withNative((api) => api.workoutActivity(JSON.parse(activityState) as WorkoutActivityState)),
      300,
    );
    return () => window.clearTimeout(id);
  }, [activityState, activityEnded, isEditing, startedAt, session.id]);

  // Mid-workout the phone sits on a bench: it shouldn't lock between sets.
  useKeepAwake(!isEditing && !activityEnded);
  const heartRate = useWatchHeartRate(session.id, !isEditing && !activityEnded);

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-6">
        <div className="flex items-center justify-between gap-3">
          {isEditing ? (
            <span className="cy-label text-muted">Editing</span>
          ) : (
            <span className="cy-label inline-flex items-center gap-1.5 text-accent-ink">
              <span className="size-1.5 bg-accent shadow-[0_0_8px_rgb(var(--accent-rgb)/0.9)]" />
              Live
              {heartRate !== null && (
                <span className="tnum ml-2 inline-flex items-center gap-1 text-text">
                  <Heart aria-hidden className="size-3.5 fill-danger text-danger" />
                  {heartRate}
                  <span className="sr-only">beats per minute, from your Apple Watch</span>
                </span>
              )}
            </span>
          )}
          <SessionDate
            defaultValue={session.date}
            onCommit={(date) =>
              updateSessionMeta({ sessionId: session.id, date }).catch(() =>
                showNotice("Couldn't save the session date."),
              )
            }
          />
        </div>
        <h1 className="sr-only">{title}</h1>
        <TitleField
          defaultValue={session.title ?? "Session"}
          label="Session title"
          onCommit={(value) => {
            setTitle(value.trim() || "Workout");
            updateSessionMeta({
              sessionId: session.id,
              title: value.trim() || null,
            }).catch(() => showNotice("Couldn't save the session title."));
          }}
          className="mt-1 text-[1.375rem] font-bold uppercase leading-tight tracking-[-0.005em] text-text sm:text-[1.75rem]"
        />

        {/* The workout's figures, ruled off like a scoreboard strip rather
            than boxed: glanced at mid-set, not read. Time first, as it's the
            one that moves (and the one accent). */}
        <dl className="mt-4 grid grid-cols-[1.05fr_0.75fr_1.2fr] border-y border-signal/25 py-3">
          <div
            className="@container min-w-0 pr-3"
            title="Workout time"
            aria-label={`Time ${clockLive && !victory ? `${elapsedMin} min` : timeLabel}`}
            suppressHydrationWarning
          >
            <dt className="cy-label text-muted">Time</dt>
            <dd className="mt-1 flex h-[1.5rem] items-end whitespace-nowrap leading-none">
              {clockLive && !victory ? (
                <LiveClock startedAt={startedAt} />
              ) : clockLive || duration ? (
                <span
                  className={cn("font-display hb-fit", clockLive ? "text-accent-ink" : "text-text")}
                  style={fitFigure(timeLabel, STAT_SIZE)}
                >
                  {timeLabel}
                </span>
              ) : (
                <span className="text-[15px] text-muted">{timeLabel}</span>
              )}
            </dd>
          </div>
          <div className="@container min-w-0 border-l border-text/[0.08] px-3">
            <dt className="cy-label text-muted">Sets</dt>
            <dd className="mt-1 flex h-[1.5rem] items-end leading-none">
              <span className="font-display hb-fit text-text" style={fitFigure(String(totalSets), STAT_SIZE)}>
                <CountUp to={totalSets} animateOnMount={false} duration={0.5} />
              </span>
            </dd>
          </div>
          <div className="@container min-w-0 border-l border-text/[0.08] pl-3">
            <dt className="cy-label text-muted">Volume</dt>
            <dd className="mt-1 flex h-[1.5rem] items-end leading-none">
              <span className="whitespace-nowrap">
                {/* Animates only when it changes, which here means a set just
                    landed. The move is the information. */}
                <span
                  className="font-display hb-fit text-text"
                  style={fitFigure(Math.round(totalForce).toLocaleString("en-US"), STAT_SIZE, "1.25rem")}
                >
                  <CountUp to={Math.round(totalForce)} animateOnMount={false} duration={0.7} separator="," />
                </span>
                <span className="ml-1 text-[12px] text-muted">{unit}</span>
              </span>
            </dd>
          </div>
        </dl>
        {coach && <p className="mt-3 text-[14px] leading-5 text-text">{coach}</p>}

        {/* Save health. Silence here used to mean "saved" and "lost" alike. */}
        {changedElsewhere && failed.size === 0 && (
          <div
            role="status"
            className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 cy-frame px-4 py-3"
          >
            <RefreshCw className="size-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 text-[13px] leading-5 text-text">
              This workout&apos;s exercises changed on another device.
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                // Whatever's uploading lands first; the device queue keeps the rest.
                await Promise.allSettled([...uploads.current]);
                window.location.reload();
              }}
            >
              Reload
            </Button>
          </div>
        )}
        {failed.size > 0 ? (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-danger/10 px-4 py-3"
          >
            <TriangleAlert className="size-4 shrink-0 text-danger" />
            <span className="min-w-0 flex-1 text-[13px] leading-5 text-text">
              <strong className="font-medium text-danger">
                {failed.size} {failed.size === 1 ? "change" : "changes"}{" "}
                didn&apos;t save.
              </strong>{" "}
              {online
                ? "Saved on this device, and trying again."
                : "Saved on this device. They'll upload when you reconnect."}
            </span>
            <Button size="sm" variant="secondary" onClick={retryFailed} disabled={inFlight > 0 || !online}>
              {inFlight > 0 ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
              Retry
            </Button>
          </div>
        ) : !online ? (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-warn/10 px-4 py-3 text-[13px] text-warn">
            <CloudOff className="size-4 shrink-0" />
            Offline. Keep logging: sets save on this device.
          </div>
        ) : inFlight > 0 ? (
          <div className="mt-3 flex items-center gap-2 px-1 text-[13px] text-muted">
            <Loader2 className="size-3 animate-spin" />
            Saving
          </div>
        ) : null}
      </header>

      {/* The lift on the bar leads: its name, the set that's next as a
          readout, and the button that logs it (the set "+ set" adds, as the
          Lock Screen's Log Set does). The rest of the workout is a queue
          under it: what's still to come, then what's done, folded. */}
      {(() => {
        const rows = exercises.map((ex, i) => ({ ex, i }));
        const barIndex = onBar ? exercises.indexOf(onBar) : -1;
        const done = rows.filter(({ ex, i }) => i !== barIndex && finishedHere(ex));
        const upcoming = rows.filter(({ ex, i }) => i !== barIndex && !finishedHere(ex));
        const doneSets = done.reduce((n, { ex }) => n + ex.sets.filter(work).length, 0);
        const donePR = done.some(({ ex }) => ex.sets.some((s) => prSets.has(s.id)));
        const addedTag = (seId: string) => {
          const slot = slots[exercises.findIndex((e) => e.seId === seId)];
          return (
            <>
              {slot && <Badge variant="muted">{slotLabel(slot)}</Badge>}
              {advanceIds.has(seId) && <Badge variant="muted">Added</Badge>}
            </>
          );
        };

        return (
          <section className="space-y-3">
            {/* Outside the panel, so the last set's still said once the
                panel gives way to "Another lift?". */}
            <p aria-live="polite" className="sr-only">
              {barSaid}
            </p>
            {onBar ? (() => {
              const ex = onBar;
              const i = barIndex;
              const last = lastFor(ex.exerciseId);
              const straight = ex.sets.filter((s) => isStraight(counted(s))).length;
              const planned = targets[ex.seId]?.sets ?? null;
              const target = straight === 0 ? targetFor(ex) : null;
              const plan = plans[i];
              const same = plan ? sameAgain(plan) : null;
              const known = same && isLogged(same.reps) ? same : null;
              // A set still being typed (no reps yet) is finished in the sheet.
              const draft = ex.sets.some((s) => !isLogged(s.reps));
              const oneTap = !isEditing && !draft && known !== null;
              const today = ex.sets.filter(work);
              return (
                // The targeting frame: the one panel with the signal's edge
                // and the corner ticks.
                <div
                  aria-label={`On the bar: ${ex.name}`}
                  role="group"
                  className="cy-frame p-5 [--cut:14px] [--frame:rgb(var(--signal-rgb)/0.35)] sm:p-6"
                >
                  <span aria-hidden className="cy-brackets pointer-events-none absolute inset-2" />
                  <div className="cy-label flex items-baseline justify-between gap-2">
                    {isEditing ? (
                      <span className="text-muted">Lift {i + 1} of {exercises.length}</span>
                    ) : (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-accent-ink">
                          <span aria-hidden className="size-1.5 bg-accent" />
                          On the bar
                        </span>
                        <span className="text-muted">
                          Lift {i + 1} of {exercises.length}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <h2 className="min-w-0 text-[1.75rem] font-bold uppercase leading-[1.05] tracking-[-0.01em] text-text [overflow-wrap:anywhere] sm:text-[2.125rem]">
                      {ex.name}
                    </h2>
                    {addedTag(ex.seId)}
                  </div>
                  <p className="cy-label mt-1.5 text-muted">{MUSCLE_LABEL[ex.primaryMuscle]}</p>
                  {ex.note && <p className="mt-2 text-[13px] text-muted">{ex.note}</p>}
                  {notes[ex.exerciseId] && (
                    // Yours, in view before the sheet opens: the seat and pin
                    // are set before the first set.
                    <p className="mt-2 flex items-start gap-2 text-[14px] leading-snug text-text [overflow-wrap:anywhere]">
                      <NotebookPen aria-hidden className="mt-[3px] size-3.5 shrink-0 text-muted" />
                      <span>
                        <span className="sr-only">Your note: </span>
                        {notes[ex.exerciseId]}
                        {unsavedNotes.has(ex.exerciseId) && <span className="text-muted"> Not saved yet.</span>}
                      </span>
                    </p>
                  )}
                  {slots[i] && <SupersetLine slot={slots[i]} exercises={exercises} index={i} className="mt-2" />}

                  {/* The set that's next, as a readout: what Log set logs. */}
                  {known && (
                    <div className="mt-5 border-t border-signal/25 pt-4">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="cy-label tnum text-muted">
                          Set {straight + 1}
                          {planned != null && straight < planned ? ` of ${planned}` : ""}
                        </span>
                        <span
                          className={cn(
                            "min-w-0 truncate text-[13px]",
                            target?.change === "up" ? "text-accent-ink" : "text-muted",
                          )}
                        >
                          {straight > 0 ? "Same again" : target ? targetReason(target, unit) : "As last time"}
                        </span>
                      </div>
                      <p className="tnum mt-2 flex items-baseline gap-x-1.5 whitespace-nowrap text-text">
                        <span className="font-display text-[clamp(2.125rem,11vw,2.75rem)] leading-none">{plainWeight(known.weight)}</span>
                        <span className="text-[15px] text-muted">{unit}</span>
                        <span aria-hidden className="mx-0.5 font-display text-[1.5rem] leading-none text-muted sm:mx-1 sm:text-[1.75rem]">
                          ×
                        </span>
                        <span className="sr-only">for</span>
                        <span className="font-display text-[clamp(2.125rem,11vw,2.75rem)] leading-none">{known.reps}</span>
                        <span className="sr-only">reps</span>
                      </p>
                    </div>
                  )}
                  <div className="mt-5 flex gap-2">
                    {oneTap ? (
                      <>
                        <Button variant="accent" size="lg" className="min-w-0 flex-1" onClick={() => logFromBar(ex.seId)}>
                          <Plus className="size-4" />
                          Log set {straight + 1}
                        </Button>
                        <Button
                          variant="secondary"
                          size="lg"
                          className="shrink-0"
                          aria-label={`Open ${ex.name}: change the numbers, its sets, swap or remove it`}
                          onClick={() => setActiveSeId(ex.seId)}
                        >
                          <Pencil className="size-4" />
                          Open
                        </Button>
                      </>
                    ) : (
                      <Button variant="accent" size="lg" className="w-full" onClick={() => setActiveSeId(ex.seId)}>
                        <Play className="size-4" />
                        {ex.sets.length > 0 ? "Continue lift" : "Start lift"}
                      </Button>
                    )}
                  </div>
                  {/* Under the button, so Log set stays in reach on a small phone. */}
                  <LastAndTarget
                    last={last ?? null}
                    target={known ? null : target}
                    today={today.length > 0 ? today : null}
                    unit={unit}
                    className="mt-5 border-t border-text/[0.08] pt-4"
                  />
                </div>
              );
            })() : (
              // Nothing on the bar: a workout started empty, or every lift done.
              <div className="cy-frame p-5 [--cut:14px] sm:p-6">
                <p className="cy-label tnum text-muted">
                  {exercises.length === 0
                    ? "Nothing on the bar"
                    : `${exercises.length} of ${exercises.length} ${exercises.length === 1 ? "lift" : "lifts"} done`}
                </p>
                <h2 className="mt-2.5 text-[1.5rem] font-bold uppercase leading-tight text-text">
                  {exercises.length === 0 ? "Pick the first lift" : "Another lift?"}
                </h2>
                <p className="mt-1 text-[14px] leading-5 text-muted">
                  {exercises.length === 0
                    ? "Add it, and log each set as you go."
                    : "Add one for this workout only, or finish below."}
                </p>
                <Button
                  variant={exercises.length === 0 ? "accent" : "secondary"}
                  size="lg"
                  className="mt-5 w-full"
                  onClick={() => setPicker(true)}
                >
                  <Plus className="size-4" />
                  Add exercise
                </Button>
              </div>
            )}

            {/* Under the lift on the bar: on a small phone it would push Log
                set below the fold. Mid-set, the countdown is in the sheet too. */}
            {!isEditing && <RestTimerCard timer={rest} />}

            {upcoming.length > 0 && (
              <div className="pt-3">
                <p className="cy-label px-1 pb-1.5 text-muted">Up next</p>
                <ol aria-label="Still to come" className="divide-y divide-text/[0.08] border-y border-text/[0.08]">
                  {upcoming.map(({ ex, i }) => (
                    <li key={ex.seId}>
                      <button
                        onClick={() => setActiveSeId(ex.seId)}
                        className="flex w-full items-center gap-3 px-1 py-3 text-left transition-colors hover:bg-text/[0.03] active:bg-text/[0.06]"
                      >
                        <span className="tnum w-5 shrink-0 text-[13px] text-muted">{i + 1}</span>
                        <span className="min-w-0 flex-1 truncate text-[15px] text-text/85">{ex.name}</span>
                        {addedTag(ex.seId)}
                        <span className="shrink-0 text-[13px] text-muted">
                          {ex.sets.some(work) ? `${ex.sets.filter(work).length} done` : MUSCLE_LABEL[ex.primaryMuscle]}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* What's done, folded to one line: the bar stays in front. */}
            {done.length > 0 && (
              // Under "Up next" it continues the same ledger, on its rule.
              <div className={upcoming.length > 0 ? "-mt-3 border-b border-text/[0.08]" : "mt-6 border-y border-text/[0.08]"}>
                <button
                  aria-expanded={showDone}
                  aria-controls="logger-done"
                  onClick={() => setShowDone((v) => !v)}
                  className="flex w-full items-center gap-3 px-1 py-3 text-left transition-colors hover:bg-text/[0.03] active:bg-text/[0.06]"
                >
                  <Check aria-hidden className="size-4 shrink-0 text-signal" />
                  <span className="cy-label text-text">Done</span>
                  <span className="tnum min-w-0 flex-1 truncate text-[13px] text-muted">
                    {done.length} {done.length === 1 ? "lift" : "lifts"}, {doneSets} {doneSets === 1 ? "set" : "sets"}
                  </span>
                  {donePR && (
                    <Badge variant="accent" className="gap-1">
                      <Zap className="size-3" />
                      PR
                    </Badge>
                  )}
                  <ChevronDown
                    aria-hidden
                    className={cn("size-4 shrink-0 text-muted transition-transform duration-200", showDone && "rotate-180")}
                  />
                </button>
                <Collapse open={showDone} id="logger-done">
                  <div className="divide-y divide-text/[0.08] border-t border-text/[0.08]">
                    {done.map(({ ex }) => {
                      const workingSets = ex.sets.filter(work);
                      const hasPR = ex.sets.some((s) => prSets.has(s.id));
                      return (
                        <button
                          key={ex.seId}
                          onClick={() => setActiveSeId(ex.seId)}
                          className="flex w-full items-center gap-3 px-1 py-3 text-left transition-colors hover:bg-text/[0.03] active:bg-text/[0.06]"
                        >
                          <span aria-hidden className="w-4 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[15px] font-medium text-text/75">{ex.name}</span>
                              {addedTag(ex.seId)}
                              {hasPR && (
                                <Badge variant="accent" className="gap-1">
                                  <Zap className="size-3" />
                                  PR
                                </Badge>
                              )}
                            </div>
                            <div className="tnum mt-0.5 truncate text-[13px] text-muted">
                              {workingSets.length > 0
                                ? notebookSets(
                                    workingSets.map((s) => ({ weight: Number(s.weight) || 0, reps: s.reps ?? 0 })),
                                    unit,
                                  )
                                : "Skipped"}
                            </div>
                          </div>
                          <Pencil className="size-3.5 shrink-0 text-muted/60" />
                        </button>
                      );
                    })}
                  </div>
                </Collapse>
              </div>
            )}

            {/* Sets in the lifter's own words, on iPhones that can read them. */}
            {exercises.length > 0 && (
              <SaySets
                exercises={spokenExercises}
                current={spokenCurrent}
                unit={unit}
                onLog={logSpokenSets}
              />
            )}

            {/* Bonus work for this session only; the program is untouched.
                With nothing on the bar, the panel above already offers it. */}
            {onBar && (
              <button
                onClick={() => setPicker(true)}
                className="flex w-full items-center gap-3 px-1 py-2 text-left transition-colors hover:bg-text/[0.03] active:bg-text/[0.06]"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-[3px] bg-text/[0.07] text-text">
                  <Plus className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium text-text">Add exercise</span>
                  <span className="block text-[13px] text-muted">This session only. Your program stays as it is.</span>
                </span>
              </button>
            )}
          </section>
        );
      })()}

      {/* Finish */}
      <section className="mt-10 cy-frame p-4">
        <label className="flex items-center justify-between gap-3 px-1 pb-4 text-[15px] text-text">
          Duration
          <span className="flex items-center gap-2">
            <input
              type="number"
              onFocus={selectAllOnFocus}
              inputMode="numeric"
              value={duration ?? ""}
              onChange={(e) => setDuration(e.target.value === "" ? null : Number(e.target.value))}
              placeholder={autoDuration != null ? String(autoDuration) : "–"}
              suppressHydrationWarning
              title={
                autoDuration != null
                  ? "Tracked from the workout clock. Type to override."
                  : "How long the session took, in minutes."
              }
              className="tnum h-9 w-20 rounded-lg bg-surface-2 px-2 text-center text-[15px] text-text focus:outline-none focus:ring-2 focus:ring-text/25"
            />
            <span className="text-[13px] text-muted">min</span>
          </span>
        </label>
        {/* `() => finish()` deliberately, not `onClick={finish}`: the latter
            hands the click event in as `force` and skips the unsaved guard. */}
        {endAsk ? (
          <div role="group" aria-label="When the workout ended" className="flex w-full flex-col gap-3">
            <p className="px-1 text-[15px] leading-5 text-text">
              Finished at {clockTime(endAsk.at)}, after your last set?
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="lg"
                className="flex-1"
                disabled={finishing}
                onClick={() => {
                  setEndAsk({ ...endAsk, chosen: "now" });
                  finish(endAsk.force, null);
                }}
              >
                {finishing && endAsk.chosen === "now" && <Loader2 className="size-4 animate-spin" />}
                No, just now
              </Button>
              <Button
                size="lg"
                className="flex-1"
                disabled={finishing}
                onClick={() => {
                  setEndAsk({ ...endAsk, chosen: "then" });
                  finish(endAsk.force, endAsk.at);
                }}
              >
                {finishing && endAsk.chosen === "then" && <Loader2 className="size-4 animate-spin" />}
                Yes, {clockTime(endAsk.at)}
              </Button>
            </div>
          </div>
        ) : confirmFinish ? (
          <div className="flex w-full flex-col gap-3">
            <p className="px-1 text-[13px] text-danger">
              {failed.size} {failed.size === 1 ? "change is" : "changes are"}{" "}
              still unsaved. Finishing now loses{" "}
              {failed.size === 1 ? "it" : "them"}.
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => setConfirmFinish(false)}
                className="flex-1"
              >
                Keep logging
              </Button>
              <Button
                variant="danger"
                onClick={() => finish(true)}
                disabled={finishing}
                className="flex-1"
              >
                Finish anyway
              </Button>
            </div>
          </div>
        ) : isEditing ? (
          <Button
            onClick={() => finish()}
            disabled={finishing}
            size="lg"
            className="w-full"
          >
            {finishing ? <Loader2 className="size-4 animate-spin" /> : <Trophy className="size-4" />}
            Save session
          </Button>
        ) : (
          // A slide (or two taps), not one tap: finishing ends the workout,
          // and a stray tap mid-set shouldn't. It resets if finishing can't
          // go ahead.
          <SlideCommit
            key={slideKey}
            label="Slide to finish"
            tapAgainLabel="Tap again to finish"
            doneLabel="Finished"
            errorLabel="Not finished"
            successTextColor="#000000"
            height={56}
            radius={3}
            holdMs={0}
            disabled={finishing}
            onConfirm={() =>
              new Promise<void>((resolve, reject) => {
                if (!finish(false, undefined, { resolve, reject })) reject(new Error("Finish didn't start"));
              })
            }
          />
        )}
      </section>

      {/* The way out of a workout started by mistake (or a past one added
          and left empty). Quiet, below the finish, and asked twice: it
          deletes everything logged here. */}
      {(!isEditing || !exercises.some((e) => e.sets.some((s) => isLogged(s.reps)))) && (
        <div className="mt-3 flex min-h-11 justify-center">
          {confirmDiscard ? (
            <div className="flex w-full items-center gap-2 cy-frame py-2 pl-4 pr-2">
              <p className="min-w-0 flex-1 text-[13px] leading-5 text-text">
                {totalSets > 0
                  ? `Discard this workout and its ${totalSets} ${totalSets === 1 ? "set" : "sets"}?`
                  : "Discard this workout?"}
              </p>
              <Button variant="ghost" onClick={() => setConfirmDiscard(false)} disabled={discarding}>
                Keep
              </Button>
              <Button variant="danger" onClick={discard} disabled={discarding}>
                {discarding && <Loader2 className="size-4 animate-spin" />}
                Discard
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDiscard(true)}
              disabled={finishing}
              className="h-11 rounded-xl px-4 text-[14px] text-muted transition-colors hover:text-danger disabled:opacity-40"
            >
              Discard workout
            </button>
          )}
        </div>
      )}

      {/* Add-exercise picker (appends to the queue) */}
      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        exercises={exerciseLibrary}
        onPick={addExercise}
      />

      {/* Active-exercise logging modal */}
      {sheet && sheetEx && (
        <ActiveExerciseModal
          key={`${sheet.id}:${sheet.n}`}
          open={sheet.open}
          exercise={sheetEx}
          exerciseLibrary={exerciseLibrary}
          lastPerformance={lastFor(sheetEx.exerciseId) ?? null}
          liftNote={notes[sheetEx.exerciseId] ?? null}
          liftNoteUnsaved={unsavedNotes.has(sheetEx.exerciseId)}
          onLiftNote={saveNote}
          target={targetFor(sheetEx)}
          superset={(() => {
            const i = exercises.findIndex((e) => e.seId === sheetEx.seId);
            return { slot: slots[i], index: i, exercises };
          })()}
          onLink={(link) => linkSuperset(sheetEx.seId, link)}
          linkedNow={linkedId === sheetEx.seId}
          onAddDrop={() => addDropSet(sheetEx.seId)}
          unit={unit}
          weightStep={weightStep}
          flashId={flashId}
          prSets={prSets}
          onClose={() => {
            weighSets();
            setActiveSeId(null);
          }}
          onSettle={weighSets}
          onEnd={() => endExercise(sheetEx.seId)}
          onAddSet={() => addSet(sheetEx.seId)}
          onUpdateSet={(setId, patch) => updateSet(sheetEx.seId, setId, patch)}
          onRemoveSet={(setId) => removeSet(sheetEx.seId, setId)}
          onSwap={(newId) => swap(sheetEx.seId, newId)}
          onRemoveExercise={() => removeExercise(sheetEx.seId)}
          showRpe={showRpe}
          rest={isEditing ? null : rest}
          sayIt={
            <SaySets
              inSheet
              exercises={spokenExercises}
              current={sheetEx.seId}
              unit={unit}
              onLog={logSpokenSets}
            />
          }
        />
      )}

      {/* Toasts above the exercise sheet: a sync notice, and the New best
          callout when a PR breaks (or the level, when a set takes a lift up
          one). Stacked so both can show at once. */}
      {(notice || banner) && (
        <Portal>
          {/* A PR rings the screen once in the accent: the record is the
              one thing worth interrupting a set for. */}
          {banner && (
            <div
              key={banner.word + banner.value + banner.name}
              aria-hidden
              className="hb-pr-edge pointer-events-none fixed inset-0 z-[54]"
            />
          )}
          <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[55] flex flex-col items-center gap-2 px-4">
            {notice && (
              <div
                role="alert"
                data-state="open"
                className="hb-toast pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl bg-elevated/95 px-4 py-3 shadow-raised backdrop-blur"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
                <p className="min-w-0 flex-1 text-xs leading-5 text-text">
                  {notice}
                </p>
                <button
                  onClick={() => setNotice(null)}
                  aria-label="Dismiss"
                  className="-mr-1 shrink-0 rounded p-1 text-muted transition-colors hover:text-text"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}
            {banner && (
              <div role="status" aria-live="polite" className="w-full max-w-md">
                {/* A record breaks through: a cut frame edged in the accent,
                    the word glitching in once. */}
                <div className="hb-plate hb-pr-banner cy-frame pointer-events-auto py-3.5 pl-5 pr-4 [--cut:12px] [--frame:rgb(var(--accent-rgb)/0.75)]">
                  <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-accent" />
                  <div className="flex items-baseline justify-between gap-3">
                    <span
                      data-text={banner.word}
                      className="hb-pr-word cy-glitch font-display shrink-0 text-[1.375rem] uppercase leading-none text-accent"
                    >
                      {banner.word}
                    </span>
                    <span className="truncate text-[13px] text-muted">{banner.name}</span>
                  </div>
                  <p className="cy-label mt-3 text-muted">{banner.label}</p>
                  <p className="font-display mt-1 text-[1.75rem] leading-none text-text">{banner.value}</p>
                </div>
              </div>
            )}
          </div>
        </Portal>
      )}

      {victory && (() => {
        const shown = finishedAs?.exercises ?? exercises;
        const totals = workTotals(shown);
        return (
          <FinishScreen
            saved={victory === "saved"}
            levelUps={finishLevels(shown, levels, levelOf)}
            records={[...prSets].filter((id) => !finishedAs?.lost.has(id) && shown.some((e) => e.sets.some((st) => st.id === id))).length}
            stats={[
              { label: "Volume", value: Math.round(totals.volume).toLocaleString(), unit },
              { label: "Sets", value: String(totals.sets) },
              { label: "Time", value: timeLabel },
            ]}
          />
        );
      })()}
    </div>
  );
}

/** The work in a workout: its sets and their volume, in the unit typed. */
function workTotals(exercises: LocalExercise[]): { sets: number; volume: number } {
  let sets = 0;
  let volume = 0;
  for (const e of exercises) {
    for (const s of e.sets) {
      if (!work(s)) continue;
      sets += 1;
      volume += (Number(s.weight) || 0) * (Number(s.reps) || 0);
    }
  }
  return { sets, volume };
}

/** Whether a set can count toward a level: work, not a warm-up, drop or rest-pause set. */
function countsForLevel(warmup: boolean | null, kind: string | null | undefined): boolean {
  return !warmup && kind !== "drop" && kind !== "rest_pause";
}

/**
 * Each lift this workout took up a level, at the level its best set reached,
 * top level first: from the sets as they stand at the finish.
 */
function finishLevels(
  exercises: readonly LocalExercise[],
  levels: LevelBaseline | null | undefined,
  levelOf: (exerciseId: string, set: LocalSet) => number | null,
): { name: string; level: LevelKey }[] {
  const best = new Map<string, { name: string; score: number }>();
  for (const e of exercises) {
    for (const x of e.sets) {
      const score = levelOf(e.exerciseId, x);
      const cur = best.get(e.exerciseId);
      if (score != null && (!cur || score > cur.score)) best.set(e.exerciseId, { name: e.name, score });
    }
  }
  const ups: { name: string; level: LevelKey }[] = [];
  for (const [id, { name, score }] of best) {
    const level = levelUp(levels?.lifts[id]?.score ?? null, score);
    if (level) ups.push({ name, level });
  }
  return ups.sort((a, b) => LEVEL_ORDER[b.level] - LEVEL_ORDER[a.level] || a.name.localeCompare(b.name));
}
const LEVEL_ORDER: Record<LevelKey, number> = { beginner: 0, novice: 1, intermediate: 2, advanced: 3, elite: 4 };

/** The workout clock's figure, ticking once a second on its own (useNow). */
function LiveClock({ startedAt }: { startedAt: number }) {
  const label = formatElapsed(useNow() - startedAt);
  return (
    <span className="font-display hb-fit text-accent-ink" style={fitFigure(label, STAT_SIZE)} suppressHydrationWarning>
      {label}
    </span>
  );
}

function ActiveExerciseModal({
  exercise,
  exerciseLibrary,
  lastPerformance,
  liftNote,
  liftNoteUnsaved,
  onLiftNote,
  target,
  superset,
  open,
  onLink,
  linkedNow,
  onAddDrop,
  unit,
  weightStep,
  flashId,
  prSets,
  onClose,
  onSettle,
  onEnd,
  onAddSet,
  onUpdateSet,
  onRemoveSet,
  onSwap,
  onRemoveExercise,
  showRpe,
  rest,
  sayIt,
}: {
  exercise: LocalExercise;
  exerciseLibrary: Exercise[];
  lastPerformance: LastPerformance | null;
  /** The lifter's own note on this movement, kept across workouts. */
  liftNote: string | null;
  liftNoteUnsaved: boolean;
  onLiftNote: (exerciseId: string, note: string | null) => void;
  /** Today's target on it (progression.ts). */
  target: Target | null;
  /** Where it sits among the session's exercises, and its superset if any. */
  superset: { slot: SupersetSlot | null; index: number; exercises: LocalExercise[] };
  /** Joins it with the exercise after it (true), or takes it out of its superset. */
  /** Whether it's open: false while it slides away after closing. */
  open: boolean;
  onLink: (link: boolean) => void;
  /** The superset was made a moment ago: its line snaps in. */
  linkedNow?: boolean;
  onAddDrop: () => void;
  unit: Unit;
  weightStep: number;
  flashId: string | null;
  prSets: Set<string>;
  onClose: () => void;
  /** The set in the editor is done with: it counts for a New best now. */
  onSettle: () => void;
  onEnd: () => void;
  onAddSet: () => void;
  onUpdateSet: (setId: string, patch: Partial<LocalSet>) => void;
  onRemoveSet: (setId: string) => void;
  onSwap: (newExerciseId: string) => void;
  onRemoveExercise: () => void;
  /** Ask for RPE (Settings). */
  showRpe: boolean;
  /** Live sessions only: the rest countdown, kept in view above End. */
  rest: RestTimerControls | null;
  /** "Say it", on iPhones that can read sets said in words. */
  sayIt?: ReactNode;
}) {
  const [swapping, setSwapping] = useState(false);
  const [q, setQ] = useState("");
  const hasSets = exercise.sets.length > 0;
  // The RPE column, for a lifter who rates sets or an exercise with a rated one.
  const rated = showRpe || exercise.sets.some((s) => s.rpe != null);
  // The set in the editor: the newest, unless an earlier one was tapped. A
  // new set takes the editor back.
  const [openId, setOpenId] = useState<string | null>(null);
  const [setCount, setSetCount] = useState(exercise.sets.length);
  if (setCount !== exercise.sets.length) {
    setSetCount(exercise.sets.length);
    if (exercise.sets.length > setCount) setOpenId(null);
  }
  const openIndex = exercise.sets.findIndex((s) => s.id === openId);
  const editIndex = openIndex >= 0 ? openIndex : exercise.sets.length - 1;
  const editing = editIndex >= 0 ? { set: exercise.sets[editIndex], index: editIndex } : null;
  // A set landing pushes what's under it down: it glides there, not jumps.
  const actionsRef = useRef<HTMLDivElement>(null);
  const linksRef = useRef<HTMLDivElement>(null);
  useGlide(actionsRef, exercise.sets.length);
  useGlide(linksRef, `${exercise.sets.length}:${superset.slot ? 1 : 0}`);
  const guide = getExerciseGuide(exercise.name);
  const [showGuide, setShowGuide] = useState(false);

  const filtered = useMemo(
    () => exerciseLibrary.filter((e) => e.id !== exercise.exerciseId && !e.archived_at && matchesExercise(e, q)),
    [q, exerciseLibrary, exercise.exerciseId],
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      fill={swapping}
      title={swapping ? "Swap movement" : exercise.name}
      footer={
        swapping ? (
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setSwapping(false)}
          >
            Cancel
          </Button>
        ) : (
          <>
            {rest && <RestTimerBar timer={rest} />}
            {/* Until the first set is in, logging it is the main action and
                skipping is the quiet one. */}
            <Button
              size="lg"
              variant={hasSets ? "primary" : "secondary"}
              className="w-full"
              onClick={onEnd}
            >
              {hasSets && <Check className="size-4" />}
              {hasSets ? "End exercise" : "Skip exercise"}
              <ArrowRight className="size-4" />
            </Button>
          </>
        )
      }
    >
      {swapping ? (
        <div>
          <div className="sticky top-0 z-10 bg-[var(--sheet-solid)] px-4 pb-3 pt-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Swap for…"
                className="pl-9"
              />
            </div>
            <p className="mt-2 px-1 text-[13px] text-muted">
              {hasSets
                ? `For this workout only. Your sets stay on ${exercise.name}, and the new movement comes in after it.`
                : "For this workout only. To change it for good, swap it in the template."}
            </p>
          </div>
          <ul className="mx-4 mb-4 divide-y divide-text/[0.06] overflow-hidden rounded-2xl bg-text/[0.04]">
            {filtered.map((e) => (
              <li key={e.id}>
                <button
                  onClick={() => {
                    onSwap(e.id);
                    setSwapping(false);
                    setQ("");
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-text/[0.05]"
                >
                  <div className="min-w-0">
                    <div className="line-clamp-2 text-[15px] text-text">{e.name}</div>
                    <div className="truncate text-[13px] text-muted">
                      {MUSCLE_LABEL[e.primary_muscle]}
                      {e.equipment ? `, ${e.equipment}` : ""}
                    </div>
                  </div>
                  {e.user_id && (
                    <span className="shrink-0 text-[13px] text-muted">Custom</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="px-4 pb-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <Badge variant="muted">{MUSCLE_LABEL[exercise.primaryMuscle]}</Badge>
            <button
              onClick={() => setSwapping(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-[3px] bg-text/[0.07] px-3 text-[13px] text-text transition-colors active:bg-text/[0.1]"
            >
              <Repeat2 className="size-3.5" />
              Swap movement
            </button>
          </div>

          <LastAndTarget
            last={lastPerformance}
            target={target}
            unit={unit}
            className="mb-4 border-b border-text/[0.08] pb-4"
          />
          {exercise.note && (
            <div className="mb-3 text-[13px] text-muted">{exercise.note}</div>
          )}
          <LiftNote
            exerciseId={exercise.exerciseId}
            exerciseName={exercise.name}
            note={liftNote}
            unsaved={liftNoteUnsaved}
            onSave={onLiftNote}
            className="mb-3"
          />
          {guide && (
            // The library's how-to, without leaving the workout.
            <div className="mb-3">
              <button
                type="button"
                aria-expanded={showGuide}
                aria-controls={`guide-${exercise.seId}`}
                onClick={() => setShowGuide((g) => !g)}
                className="hb-hit inline-flex items-center gap-1 text-[13px] text-muted transition-colors hover:text-text"
              >
                How it&apos;s done
                <ChevronDown aria-hidden className={cn("size-3.5 transition-transform duration-200", showGuide && "rotate-180")} />
              </button>
              <Collapse open={showGuide} id={`guide-${exercise.seId}`}>
                <p className="mt-2 rounded-xl bg-text/[0.04] px-3.5 py-3 text-[14px] leading-[1.55] text-muted">{guide}</p>
              </Collapse>
            </div>
          )}

          {superset.slot && (
            <SupersetLine
              slot={superset.slot}
              exercises={superset.exercises}
              index={superset.index}
              className={cn("mb-3", linkedNow && "hb-link-in")}
            />
          )}

          <div className="grid grid-cols-1 gap-2">
            {/* Sets done are a quiet record, one line each; the set being
                worked is the big editor, in its place in the order. Tapping
                a line opens that set there. */}
            {(() => {
              const line = (s: LocalSet) => {
                const i = exercise.sets.indexOf(s);
                return (
                  <SetLine
                    key={s.id}
                    label={setLabel(exercise.sets, i)}
                    set={s}
                    rated={rated}
                    unit={unit}
                    isPR={prSets.has(s.id)}
                    flash={s.id === flashId}
                    onOpen={() => {
                      onSettle();
                      setOpenId(s.id);
                    }}
                  />
                );
              };
              const before = exercise.sets.slice(0, editIndex);
              const after = exercise.sets.slice(editIndex + 1);
              return (
                <div role="group" aria-label="Sets" className="tnum">
                  {exercise.sets.length > 1 && (
                    // Column heads for the eye; each line's button says it all to a screen reader.
                    <div aria-hidden className={cn(rated ? SET_COLUMNS : SET_COLUMNS_UNRATED, "pb-1.5 text-[12px] text-muted")}>
                      <span>Set</span>
                      <span className="text-right">{unit}</span>
                      <span className="text-right">Reps</span>
                      {rated && <span className="text-right">RPE</span>}
                      <span />
                    </div>
                  )}
                  {before.length > 0 && (
                    <div className="mb-2 divide-y divide-text/[0.07] border-y border-text/[0.07]">
                      {before.map(line)}
                    </div>
                  )}
                  {editing && (
                    <SetRow
                      key={editing.set.id}
                      label={setLabel(exercise.sets, editing.index)}
                      set={editing.set}
                      showRpe={showRpe}
                      unit={unit}
                      weightStep={weightStep}
                      flash={editing.set.id === flashId}
                      isPR={prSets.has(editing.set.id)}
                      onChange={(patch) => onUpdateSet(editing.set.id, patch)}
                      onRemove={() => {
                        setOpenId(null);
                        onRemoveSet(editing.set.id);
                      }}
                    />
                  )}
                  {after.length > 0 && (
                    <div className="mt-2 divide-y divide-text/[0.07] border-y border-text/[0.07]">
                      {after.map(line)}
                    </div>
                  )}
                </div>
              );
            })()}

            <div ref={actionsRef} className="grid grid-cols-1 gap-2">
              <Button
                variant={hasSets ? "secondary" : "primary"}
                size="lg"
                onClick={onAddSet}
                className="mt-1 w-full"
              >
                <Plus className="size-4" />
                {exercise.sets.length === 0
                  ? "Log first set"
                  : "Add set"}
              </Button>
              {hasSets && !exercise.sets[exercise.sets.length - 1].isWarmup && (
                <Button variant="ghost" size="lg" onClick={onAddDrop} className="w-full">
                  <ArrowDownRight className="size-4" />
                  Add drop set
                </Button>
              )}
              {sayIt}
            </div>
          </div>

          <div ref={linksRef} className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            {superset.slot ? (
              <button
                onClick={() => onLink(false)}
                className="inline-flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-text"
              >
                <Unlink className="size-3.5" />
                Take out of superset
              </button>
            ) : superset.exercises[superset.index + 1] ? (
              <button
                onClick={() => onLink(true)}
                className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-text"
              >
                <Link2 className="size-3.5 shrink-0" />
                <span className="truncate">Superset with {superset.exercises[superset.index + 1].name}</span>
              </button>
            ) : null}
            <button
              onClick={onRemoveExercise}
              className="inline-flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-danger"
            >
              <Trash2 className="size-3.5" />
              Remove from session
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/**
 * "A1, with Seated Cable Row. No rest in between; rest after the round."
 * The partners named in order, the rest said once.
 */
function SupersetLine({
  slot,
  exercises,
  index,
  className,
}: {
  slot: SupersetSlot;
  exercises: LocalExercise[];
  index: number;
  className?: string;
}) {
  const partners = slot.members.filter((m) => m !== index).map((m) => exercises[m]?.name ?? "Exercise");
  return (
    <p className={cn("flex items-start gap-1.5 text-[13px] text-muted", className)}>
      <Link2 className="mt-0.5 size-3.5 shrink-0" />
      <span className="min-w-0">
        <span className="text-text">Superset {slotLabel(slot)}</span>, with {partners.join(" and ")}. No rest in between;
        rest after the round.
      </span>
    </p>
  );
}

/** A set's name in its exercise: "Set 2", or what kind it is. Plain sets are numbered alone. */
function setLabel(sets: LocalSet[], i: number): string {
  const set = sets[i];
  if (set.isWarmup) return "Warm-up";
  if (set.kind === "drop") return "Drop set";
  if (set.kind === "rest_pause") return "Rest-pause";
  return `Set ${sets.slice(0, i + 1).filter((s) => !s.isWarmup && s.kind == null).length}`;
}

/** What a set counts for, said once it isn't a plain one (set-kinds.ts). */
const KIND_NOTE = {
  warmup: "A warm-up: not counted in your totals or the plan.",
  drop: "Counts in your totals, not toward the plan's sets.",
  rest_pause: "Counts in your totals, not toward the plan's sets.",
} as const;

/**
 * Last session and today's target in two aligned rows, the way a lifter
 * reads a training card: down the weights, not across a sentence. Mid
 * exercise, today's sets so far take the target's place.
 */
function LastAndTarget({
  last,
  target,
  today,
  unit,
  className,
}: {
  last: LastPerformance | null;
  target: Target | null;
  today?: LocalSet[] | null;
  unit: Unit;
  className?: string;
}) {
  if (!last && !target && !today) return null;
  return (
    <dl
      className={cn(
        "tnum grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2.5 text-[15px] leading-5 [text-wrap:balance]",
        className,
      )}
    >
      {last && (
        <>
          <dt className="text-[13px] text-muted">Last session</dt>
          <dd className="text-text/85">
            {keepSetsTogether(
              notebookSets(
                last.sets.map((s) => ({ weight: toDisplayWeight(s.weight_kg, unit), reps: s.reps })),
                unit,
              ),
            )}
            <span className="ml-2 whitespace-nowrap text-[13px] text-muted">
              {format(parseISO(last.session_date), "d MMM")}
            </span>
          </dd>
        </>
      )}
      {today ? (
        <>
          <dt className="text-[13px] text-muted">Today so far</dt>
          <dd className="font-semibold text-text">
            {keepSetsTogether(
              notebookSets(
                today.map((s) => ({ weight: Number(s.weight) || 0, reps: s.reps ?? 0 })),
                unit,
              ),
            )}
          </dd>
        </>
      ) : target ? (
        <>
          <dt className="text-[13px] text-muted">Today&apos;s target</dt>
          <dd>
            <span className="whitespace-nowrap font-semibold text-text">{targetLabel(target, unit)}</span>
            <span
              className={cn(
                "ml-2 whitespace-nowrap text-[13px]",
                target.change === "up" ? "text-accent-ink" : "text-muted",
              )}
            >
              {targetReason(target, unit)}
            </span>
          </dd>
        </>
      ) : null}
    </dl>
  );
}

/** A weight as the readout shows it: 80, 62.5, 61.25. */
function plainWeight(weight: number): string {
  return String(Number(weight.toFixed(2)));
}

/** "62.5 kg × 11" never splits across lines; a list wraps only after a comma. */
function keepSetsTogether(text: string): string {
  return text.replace(/ (kg|lb|×)/g, "\u00a0$1").replace(/× /g, "×\u00a0");
}

/** The set table's columns: label, weight, reps, RPE, a marker. */
const SET_COLUMNS = "grid grid-cols-[minmax(0,1fr)_4.5rem_3rem_3rem_1.25rem] items-center gap-x-2 px-1";
/** The same without RPE, for a lifter who doesn't rate sets. */
const SET_COLUMNS_UNRATED = "grid grid-cols-[minmax(0,1fr)_4.5rem_3rem_1.25rem] items-center gap-x-2 px-1";

/** A set already done, as one line of the record. Tap to edit it. */
function SetLine({
  label,
  set,
  rated,
  unit,
  isPR,
  flash,
  onOpen,
}: {
  label: string;
  set: LocalSet;
  /** Has the RPE column. */
  rated: boolean;
  unit: Unit;
  isPR?: boolean;
  flash?: boolean;
  onOpen: () => void;
}) {
  // A plain button, so it's announced as one: "Set 2, 80 kg by 8 reps, RPE 8, a record. Edit".
  const spoken = [
    label,
    `${trimNum(Number(set.weight) || 0)} ${unit} by ${set.reps ?? 0} ${set.reps === 1 ? "rep" : "reps"}`,
    set.rpe != null ? `RPE ${set.rpe}` : null,
    isPR ? "a record" : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${spoken}. Edit`}
      className={cn(
        rated ? SET_COLUMNS : SET_COLUMNS_UNRATED,
        "hb-hit w-full py-2.5 text-left text-[15px] transition-colors hover:bg-text/[0.03] active:bg-text/[0.05]",
        flash && "hb-set-in",
      )}
    >
      <span className={cn("truncate text-[13px]", set.isWarmup ? "text-warn" : "text-muted")}>
        {label}
      </span>
      <span className="text-right text-text">
        {set.weight == null ? "–" : trimNum(set.weight)}
      </span>
      <span className="text-right text-text">
        {set.reps ?? "–"}
      </span>
      {rated && (
        <span className="text-right text-muted">
          {set.rpe ?? ""}
        </span>
      )}
      <span className="flex justify-end">
        {isPR && <Zap aria-label="Record" className="size-3.5 fill-current text-accent" />}
      </span>
    </button>
  );
}

function SetRow({
  label,
  set,
  showRpe,
  unit,
  weightStep,
  flash,
  isPR,
  onChange,
  onRemove,
}: {
  /** "Set 2", "Drop set" (setLabel). */
  label: string;
  set: LocalSet;
  /** Ask for RPE (Settings); a set that has one shows it anyway. */
  showRpe: boolean;
  unit: Unit;
  weightStep: number;
  flash?: boolean;
  isPR?: boolean;
  onChange: (patch: Partial<LocalSet>) => void;
  onRemove: () => void;
}) {
  return (
    <div
      className={cn(
        "rounded-3xl p-3.5",
        set.isWarmup ? "bg-warn/[0.07]" : isPR ? "bg-accent/[0.09]" : "bg-text/[0.05]",
        flash && "hb-set-in",
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="flex items-center gap-2 tnum text-[15px] font-semibold text-text">
          {set.isWarmup ? (
            label
          ) : (
            // The set's kind, picked by name from the system's own menu:
            // plain, drop, rest-pause. The words show the choice and the
            // select lies invisibly over them (44pt tall): a select is as
            // wide as its longest option at iOS's 16px floor, which pushed
            // the delete button past the panel on a 320pt phone.
            <span
              className={cn(
                "relative -mx-1.5 inline-flex items-center rounded-[3px] py-0.5 pl-1.5 pr-6 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-signal/70",
                set.kind && "bg-text/[0.07]",
              )}
            >
              <span aria-hidden className="whitespace-nowrap">
                {set.kind === "drop" ? "Drop set" : set.kind === "rest_pause" ? "Rest-pause" : label}
              </span>
              <select
                value={set.kind ?? "plain"}
                onChange={(e) =>
                  onChange({ kind: e.target.value === "plain" ? null : (e.target.value as SetKind) })
                }
                aria-label={`${label}: set type`}
                className="absolute inset-x-0 top-1/2 h-11 w-full -translate-y-1/2 cursor-pointer appearance-none opacity-0"
              >
                <option value="plain">{set.kind ? "Straight set" : label}</option>
                <option value="drop">Drop set</option>
                <option value="rest_pause">Rest-pause</option>
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-1.5 size-3.5 text-muted" />
            </span>
          )}
          {isPR && (
            <span className="inline-flex items-center gap-1 rounded-[3px] bg-accent px-2 py-0.5 text-[11px] font-semibold text-black">
              <Zap className="size-2.5" />
              PR
            </span>
          )}
        </span>
        <div className="flex items-center gap-1">
          {(showRpe || set.rpe != null) && (
            <label className="flex items-center gap-1.5 text-[13px] text-muted">
              {/* On a 320pt phone the box says it itself (its placeholder),
                  so a drop set's longer name still fits the row. */}
              <abbr
                title="Rate of perceived exertion: 10 is nothing left, 8 is two more reps in the tank"
                className="no-underline max-[359px]:hidden"
              >
                RPE
              </abbr>
              <input
                aria-label="RPE, effort out of 10 (optional)"
                placeholder="RPE"
                type="number"
                onFocus={selectAllOnFocus}
                inputMode="decimal"
                step={0.5}
                min={0}
                max={10}
                value={set.rpe ?? ""}
                onChange={(e) =>
                  onChange({
                    rpe: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                className="tnum h-9 w-12 rounded-lg bg-text/[0.06] px-1 text-center text-[15px] text-text placeholder:text-transparent focus:outline-none focus:ring-2 focus:ring-text/25 max-[359px]:placeholder:text-muted/60"
              />
            </label>
          )}
          <button
            aria-label="Warm-up set"
            aria-pressed={set.isWarmup}
            onClick={() => onChange({ isWarmup: !set.isWarmup })}
            className={cn(
              "hb-hit flex size-10 items-center justify-center rounded-[3px] transition-colors",
              set.isWarmup ? "bg-warn/15 text-warn" : "bg-text/[0.06] text-muted hover:text-text",
            )}
          >
            <Flame className="size-4" />
          </button>
          {/* Set apart from the warm-up toggle, so a thumb aiming for one
              can't land on the other: each has a 44pt target, and they
              don't overlap. */}
          <button
            aria-label="Delete set"
            onClick={onRemove}
            className="hb-hit ml-2 flex size-10 items-center justify-center rounded-[3px] bg-text/[0.06] text-muted transition-colors hover:text-danger"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
      {(set.isWarmup || set.kind) && (
        <p className="-mt-1.5 mb-3 px-0.5 text-[12px] text-muted">
          {KIND_NOTE[set.isWarmup ? "warmup" : set.kind!]}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="mb-1.5 px-1 tnum text-[12px] text-muted">
            Weight, {unit}
          </div>
          <NumberStepper
            size="lg"
            ariaLabel={`${label} weight, ${unit}`}
            value={set.weight}
            onChange={(v) => onChange({ weight: Number.isNaN(v) ? null : v })}
            step={weightStep}
            precision={2}
            max={unit === "lb" ? 2000 : 900}
          />
        </div>
        <div>
          <div className="mb-1.5 px-1 tnum text-[12px] text-muted">
            Reps
          </div>
          <NumberStepper
            size="lg"
            ariaLabel={`${label} reps`}
            value={set.reps}
            onChange={(v) => onChange({ reps: Number.isNaN(v) ? null : v })}
            step={1}
            precision={0}
            max={999}
          />
        </div>
      </div>
    </div>
  );
}
