/**
 * Strength levels for a lifter named by id, with whatever client the caller
 * has: the lifter's own, or the service role building the widgets' and the
 * watch's payloads (no signed-in user). Every read is scoped to `userId`
 * explicitly; level_sets honours `p_user` only without a signed-in caller.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { selectAll } from "@/lib/data/paginate";
import {
  LEVELED_LIFTS,
  LEVEL_WINDOW_DAYS,
  daysBefore,
  isBodyweightLift,
  liftLevels,
  overallLevel,
  type LevelSet,
  type Lifter,
  type LiftLevel,
  type OverallLevel,
} from "@/lib/strength-levels";

const BODY_LIFTS = LEVELED_LIFTS.filter(isBodyweightLift);

/**
 * The sets that count toward a level, one per lift per session, since
 * `since` (yyyy-MM-dd), each with the bodyweight on its day. Paged.
 */
export async function readLevelSets(
  db: SupabaseClient<Database>,
  { since, excludeSessionId, userId }: { since: string; excludeSessionId?: string; userId?: string },
): Promise<LevelSet[]> {
  const rows = await selectAll((from, to) =>
    db
      .rpc("level_sets", {
        p_names: [...LEVELED_LIFTS],
        p_body_names: BODY_LIFTS,
        p_since: since,
        ...(excludeSessionId ? { p_exclude_session: excludeSessionId } : {}),
        ...(userId ? { p_user: userId } : {}),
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

/** The latest weigh-in on or before `day` (kg), or null; ties as level_sets breaks them. */
export async function readBodyweightOn(
  db: SupabaseClient<Database>,
  day: string,
  userId?: string,
): Promise<number | null> {
  let q = db.from("bodyweight_log").select("weight_kg").lte("date", day);
  if (userId) q = q.eq("user_id", userId);
  const { data, error } = await q
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.[0] ? Number(data[0].weight_kg) : null;
}

/**
 * The bodyweight a set on `day` is measured at, as level_sets finds it: the
 * latest weigh-in on or before the day, else the first one after; null with
 * none at all.
 */
export async function readBodyweightNear(
  db: SupabaseClient<Database>,
  day: string,
  userId?: string,
): Promise<number | null> {
  const before = await readBodyweightOn(db, day, userId);
  if (before != null) return before;
  let q = db.from("bodyweight_log").select("weight_kg").gt("date", day);
  if (userId) q = q.eq("user_id", userId);
  const { data, error } = await q
    .order("date", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(1);
  if (error) throw error;
  return data?.[0] ? Number(data[0].weight_kg) : null;
}

/** Every lift's level and the overall one, for `userId` on `today` (their calendar). */
export async function levelsFor(
  db: SupabaseClient<Database>,
  userId: string,
  today: string,
): Promise<{ lifts: LiftLevel[]; overall: OverallLevel | null }> {
  const [profile, all, bodyweightKg] = await Promise.all([
    db
      .from("profile")
      .select("sex, birth_date, birth_year")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) throw error;
        return data;
      }),
    readLevelSets(db, { since: daysBefore(today, LEVEL_WINDOW_DAYS), userId }),
    readBodyweightOn(db, today, userId),
  ]);
  const lifter: Lifter = {
    sex: profile?.sex ?? null,
    birthDate: profile?.birth_date ?? null,
    birthYear: profile?.birth_year ?? null,
    bodyweightKg,
  };
  const lifts = liftLevels(
    all.filter((s) => s.date <= today),
    lifter,
    today,
  );
  return { lifts, overall: overallLevel(lifts) };
}
