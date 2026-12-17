import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";
import type { Exercise } from "@/lib/data/exercises";
import { getExerciseStats } from "@/lib/data/exercise-stats";
import { STALE_CLOCK_MS } from "@/lib/workout-clock";
import { selectAll } from "@/lib/data/paginate";
import { isLogged, isStraight } from "@/lib/set-kinds";

export type Session = Database["public"]["Tables"]["session"]["Row"];
export type SessionExercise =
  Database["public"]["Tables"]["session_exercise"]["Row"];
export type WorkoutSet = Database["public"]["Tables"]["set"]["Row"];
export type SessionSummary =
  Database["public"]["Views"]["v_session_summary"]["Row"];

export type SessionExerciseFull = SessionExercise & {
  exercise: Exercise | null;
  set: WorkoutSet[];
};

export type SessionDetail = Session & {
  session_exercise: SessionExerciseFull[];
};

export type ActiveSession = {
  id: string;
  title: string | null;
  /** When it started (ISO), for the banner's running clock. */
  startedAt: string;
  workingSets: number;
  exerciseCount: number;
  /** Left open past {@link STALE_CLOCK_MS}: a session someone forgot to finish,
   *  not a workout under way. It doesn't block starting another (the watch
   *  draws the same line). */
  stale: boolean;
};

/**
 * The most recent unfinished session, if any: the resume banner, and the
 * program card's "In progress" state. Cached per request, so the layout and
 * the page share one lookup.
 */
export const getActiveSession = cache(async function getActiveSession(): Promise<ActiveSession | null> {
  const supabase = await createClient();
  const { data: sess, error } = await supabase
    .from("session")
    .select("id, title, created_at")
    .is("finished_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!sess) return null;

  const { data: summary } = await supabase
    .from("v_session_summary")
    .select("working_sets, exercise_count")
    .eq("session_id", sess.id)
    .maybeSingle();

  return {
    id: sess.id,
    title: sess.title,
    startedAt: sess.created_at,
    workingSets: Number(summary?.working_sets ?? 0),
    exerciseCount: Number(summary?.exercise_count ?? 0),
    stale: Date.now() - Date.parse(sess.created_at) > STALE_CLOCK_MS,
  };
});

/**
 * Per-session rollups for history + dashboard, most recent first. `since`
 * (yyyy-MM-dd, inclusive) bounds the read to a window, so a page that only
 * charts the last year doesn't pull a lifter's whole history.
 */
export async function getSessionSummaries(
  options: { since?: string; limit?: number } = {},
): Promise<SessionSummary[]> {
  const supabase = await createClient();
  const query = () => {
    let q = supabase
      .from("v_session_summary")
      .select("*")
      .order("session_date", { ascending: false })
      .order("session_id", { ascending: false });
    if (options.since) q = q.gte("session_date", options.since);
    return q;
  };
  if (options.limit) {
    const { data, error } = await query().limit(options.limit);
    if (error) throw error;
    return data ?? [];
  }
  // All of it (History): years of training outgrow one response.
  return selectAll((from, to) => query().range(from, to));
}

/** Whether the lifter has logged any session at all, however long ago. */
export async function hasAnySession(): Promise<boolean> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("session")
    .select("id", { count: "exact", head: true })
    .limit(1);
  if (error) throw error;
  return (count ?? 0) > 0;
}

/** Full session with its exercises and every set (warmups included). */
export async function getSessionDetail(
  id: string,
): Promise<SessionDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("session")
    .select("*, session_exercise(*, exercise(*), set(*))")
    .eq("id", id)
    .order("position", {
      ascending: true,
      referencedTable: "session_exercise",
    })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const detail = data as unknown as SessionDetail;
  // Sets aren't orderable via nested `.order` here, so sort in memory.
  for (const se of detail.session_exercise) {
    se.set.sort((a, b) => a.set_number - b.set_number);
  }
  return detail;
}

/** What the template asked of each of the session's exercises. */
export type SessionTarget = {
  /** Working sets planned; null without a target. */
  sets: number | null;
  /** Seconds to rest after each set; null for the lifter's usual. */
  rest: number | null;
  /** The rep range, as the template writes it ("6-8"); null without one. */
  reps: string | null;
};

/**
 * The targets and rests for a session's exercises, keyed by session_exercise
 * id. They're the template's as it was when the session started
 * (start_session copies them), so editing the template later, reordering
 * included, never changes a session's; an exercise added mid-session has none.
 */
export function sessionTargets(session: SessionDetail): Record<string, SessionTarget> {
  const targets: Record<string, SessionTarget> = {};
  for (const se of session.session_exercise) {
    if (se.target_sets == null && se.rest_seconds == null && se.target_rep_range == null) continue;
    targets[se.id] = { sets: se.target_sets, rest: se.rest_seconds, reps: se.target_rep_range };
  }
  return targets;
}

export type LastPerformance = {
  session_date: string;
  sets: { set_number: number; weight_kg: number; reps: number; rpe: number | null }[];
};

export type ExercisePR = { bestWeightKg: number; bestEst1rm: number };

/**
 * All-time working-set bests per exercise, drawn from PRIOR sessions only (the
 * current session is excluded so re-editing today's numbers can't inflate the
 * baseline). Powers the mid-workout "Removal" PR callout. Keyed by exercise_id;
 * every exercise the user has ever trained is included, so movements added or
 * swapped in mid-session already have their baseline client-side.
 */
export async function getExercisePRs(
  excludeSessionId: string,
): Promise<Record<string, ExercisePR>> {
  const stats = await getExerciseStats(excludeSessionId);
  const result: Record<string, ExercisePR> = {};
  for (const s of stats) {
    result[s.exercise_id] = {
      bestWeightKg: Number(s.top_weight_kg),
      bestEst1rm: Number(s.best_est_1rm),
    };
  }
  return result;
}

/**
 * The most recent prior working-set performance for each of the given
 * exercises. Powers the inline "last: 60kg×5" target on the log screen. The
 * `last_performances()` RPC picks each exercise's latest session in Postgres,
 * so a movement not trained for months still finds its numbers (a raw read
 * of recent sets could run past the row cap before reaching it).
 */
export async function getLastPerformances(
  exerciseIds: string[],
  excludeSessionId?: string,
): Promise<Record<string, LastPerformance>> {
  if (exerciseIds.length === 0) return {};
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("last_performances", {
    p_exercise_ids: exerciseIds,
    ...(excludeSessionId ? { p_exclude_session: excludeSessionId } : {}),
  });
  if (error) throw error;

  const result: Record<string, LastPerformance> = {};
  for (const row of data ?? []) {
    const entry = (result[row.exercise_id] ??= {
      session_date: row.session_date,
      sets: [],
    });
    entry.sets.push({
      set_number: row.set_number,
      weight_kg: Number(row.weight_kg),
      reps: row.reps,
      rpe: row.rpe == null ? null : Number(row.rpe),
    });
  }
  return result;
}

/**
 * The date of the last workout with sets in it before this one (yyyy-MM-dd),
 * or null for a first. The logger says when a workout comes after a break.
 */
export async function getLastWorkoutDate(session: { id: string; date: string }): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_session_summary")
    .select("session_date")
    .neq("session_id", session.id)
    .lte("session_date", session.date)
    .gt("working_sets", 0)
    .order("session_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.session_date ?? null;
}

export type RecentWorkout = {
  id: string;
  title: string | null;
  date: string;
  /** What was done, in order: the exercises with logged sets. */
  exercises: {
    name: string;
    muscle: Exercise["primary_muscle"] | null;
    /** Straight sets (not warm-ups, drops or rest-pause), in kg. */
    sets: { weightKg: number; reps: number }[];
  }[];
};

/**
 * The last few finished workouts that are worth doing again, newest first:
 * ones with sets in them, and only the latest of any that trained the same
 * lifts (a circuit done four times shows once). For the Log page.
 */
export async function getRecentWorkouts(count = 3): Promise<RecentWorkout[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("session")
    .select(
      "id, title, date, created_at, session_exercise(position, exercise_id, exercise(name, primary_muscle), set(set_number, weight_kg, reps, is_warmup, kind))",
    )
    .not("finished_at", "is", null)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(15);
  if (error) throw error;
  const seen = new Set<string>();
  const out: RecentWorkout[] = [];
  for (const s of data ?? []) {
    const done = [...s.session_exercise]
      .sort((a, b) => a.position - b.position)
      .filter((se) => se.set.some((st) => isLogged(st.reps)));
    if (done.length === 0) continue;
    const lifts = [...new Set(done.map((se) => se.exercise_id))].sort().join(",");
    if (seen.has(lifts)) continue;
    seen.add(lifts);
    out.push({
      id: s.id,
      title: s.title,
      date: s.date,
      exercises: done.map((se) => ({
        name: se.exercise?.name ?? "Exercise",
        muscle: se.exercise?.primary_muscle ?? null,
        sets: [...se.set]
          .sort((a, b) => a.set_number - b.set_number)
          .filter((st) => isStraight({ warmup: st.is_warmup, kind: st.kind, reps: st.reps }))
          .map((st) => ({ weightKg: Number(st.weight_kg), reps: st.reps })),
      })),
    });
    if (out.length >= count) break;
  }
  return out;
}

/** Which lift was in which session, for History's lift filter (see {@link liftIndex}). */
export async function getSessionLiftRows(): Promise<{ session_id: string; exercise_id: string }[]> {
  const supabase = await createClient();
  return selectAll((from, to) =>
    supabase.from("session_exercise").select("session_id, exercise_id, id").order("id").range(from, to),
  );
}

/**
 * Each lift's sessions as their places in `sessions` (History's list), so
 * the lift filter works on the page with no round trip and stays small
 * however long the record.
 */
export function liftIndex(
  rows: { session_id: string; exercise_id: string }[],
  sessions: SessionSummary[],
): Record<string, number[]> {
  const at = new Map(sessions.map((s, i) => [s.session_id, i]));
  const sets: Record<string, Set<number>> = {};
  for (const r of rows) {
    const i = at.get(r.session_id);
    if (i != null && r.exercise_id) (sets[r.exercise_id] ??= new Set()).add(i);
  }
  return Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, [...v]]));
}

/** The sessions a lift was done in, for History's lift filter. */
export async function getSessionIdsWithExercise(exerciseId: string): Promise<string[]> {
  const supabase = await createClient();
  const rows = await selectAll((from, to) =>
    supabase
      .from("session_exercise")
      .select("session_id, id")
      .eq("exercise_id", exerciseId)
      .order("id")
      .range(from, to),
  );
  return [...new Set(rows.map((r) => r.session_id))];
}

export type DeletedWorkout = {
  id: string;
  title: string | null;
  date: string;
  workingSets: number;
  deletedAt: string;
};

/** Recently deleted: workouts deleted in the last 30 days, newest deletion first. */
export async function getDeletedWorkouts(): Promise<DeletedWorkout[]> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("deleted_session")
    .select("id, title, session_date, working_sets, deleted_at")
    .gte("deleted_at", since)
    .order("deleted_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []).map((d) => ({
    id: d.id,
    title: d.title,
    date: d.session_date,
    workingSets: d.working_sets,
    deletedAt: d.deleted_at,
  }));
}
