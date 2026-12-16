import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { selectAll } from "@/lib/data/paginate";
import { getProfile } from "@/lib/data/profile";
import { getToday } from "@/lib/settings";
import {
  LEVELED_LIFTS,
  LEVEL_WINDOW_DAYS,
  daysBefore,
  isBodyweightLift,
  levelBaseline,
  liftLevels,
  overallLevel,
  type LevelBaseline,
  type LevelSet,
  type Lifter,
  type LiftLevel,
  type OverallLevel,
} from "@/lib/strength-levels";

const BODY_LIFTS = LEVELED_LIFTS.filter(isBodyweightLift);

/**
 * The lifter's sets that count toward a level, one per lift per session,
 * since `since` (yyyy-MM-dd), each with the bodyweight on its day. Paged:
 * a long year of training can pass one response.
 */
export async function getLevelSets(since: string, excludeSessionId?: string): Promise<LevelSet[]> {
  const supabase = await createClient();
  const rows = await selectAll((from, to) =>
    supabase
      .rpc("level_sets", {
        p_names: [...LEVELED_LIFTS],
        p_body_names: BODY_LIFTS,
        p_since: since,
        ...(excludeSessionId ? { p_exclude_session: excludeSessionId } : {}),
      })
      .order("exercise_id")
      .order("session_id")
      .range(from, to),
  );
  return rows.map((r) => ({
    exerciseId: r.exercise_id,
    name: r.exercise_name,
    weightKg: Number(r.weight_kg),
    reps: r.reps,
    date: r.session_date,
    bodyweightKg: r.bodyweight_kg == null ? null : Number(r.bodyweight_kg),
  }));
}

export type StrengthLevels = {
  lifts: LiftLevel[];
  overall: OverallLevel | null;
  /** The lifter's sex, age and so on, as levels read them. */
  lifter: Lifter;
  /**
   * What's missing for levels to be right: no bodyweight ever logged (no
   * level at all), or no sex given (levels use the midpoint of the men's
   * and women's standards until it is). "other" is an answer, not a gap.
   */
  missing: { bodyweight: boolean; sex: boolean };
  /** Lifts with a level that were trained this year but couldn't be rated (no bodyweight). */
  unrated: number;
};

/** The latest weigh-in on or before `day` (kg), or null. */
export async function getBodyweightOn(day: string): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bodyweight_log")
    .select("weight_kg")
    .lte("date", day)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    // The same tie-break as level_sets, so a target and the score it's
    // read against use the same weigh-in when two share a day and a time.
    .order("id", { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.[0] ? Number(data[0].weight_kg) : null;
}

/** Every lift's level and the overall one, for the signed-in lifter. Cached per request. */
export const getStrengthLevels = cache(async (): Promise<StrengthLevels> => {
  const today = await getToday();
  const [profile, all, bodyweightKg] = await Promise.all([
    getProfile(),
    getLevelSets(daysBefore(today, LEVEL_WINDOW_DAYS)),
    getBodyweightOn(today),
  ]);
  const lifter: Lifter = {
    sex: profile?.sex ?? null,
    birthDate: profile?.birth_date ?? null,
    birthYear: profile?.birth_year ?? null,
    bodyweightKg,
  };
  // A workout dated after today (another time zone's tomorrow, a mistyped
  // date) counts for nothing yet, here as in the levels themselves.
  const sets = all.filter((s) => s.date <= today);
  const lifts = liftLevels(sets, lifter, today);
  const rated = new Set(lifts.map((l) => l.exerciseId));
  const unrated = new Set(sets.filter((s) => !rated.has(s.exerciseId)).map((s) => s.exerciseId)).size;
  return {
    lifts,
    overall: overallLevel(lifts),
    lifter,
    missing: {
      bodyweight: sets.length > 0 && sets.every((s) => s.bodyweightKg == null),
      sex: !profile?.sex,
    },
    unrated,
  };
});

/**
 * Where each lift with a level stood before this workout, keyed by the
 * library exercise's id, so the logger can say when a set takes one up a
 * level. Null when there's nothing to go on (no bodyweight) or the read
 * failed: the logger then just doesn't call level-ups, and never fails to
 * open over it.
 */
export async function getLevelBaseline(
  sessionId: string,
  library: readonly { id: string; name: string; user_id: string | null }[],
): Promise<LevelBaseline | null> {
  try {
    const today = await getToday();
    const [profile, sets, bodyweightKg] = await Promise.all([
      getProfile(),
      getLevelSets(daysBefore(today, LEVEL_WINDOW_DAYS), sessionId),
      getBodyweightOn(today),
    ]);
    const base = levelBaseline(
      sets.filter((s) => s.date <= today),
      { sex: profile?.sex ?? null, birthDate: profile?.birth_date ?? null, birthYear: profile?.birth_year ?? null, bodyweightKg },
      today,
    );
    if (!base) return null;
    // Only the library's own lifts count (a custom exercise that shares a name doesn't).
    const lifts: LevelBaseline["lifts"] = {};
    for (const e of library) {
      if (e.user_id == null && base.lifts[e.name]) lifts[e.id] = base.lifts[e.name];
    }
    return { bodyweightKg: base.bodyweightKg, lifts };
  } catch {
    return null;
  }
}
