import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getLastPerformances } from "@/lib/data/sessions";
import { daysBetween, nextTarget, targetLabel, targetReason } from "@/lib/progression";
import { toDisplayWeight, type Unit } from "@/lib/units";

/** What a workout opens with: its first lift and today's numbers for it. */
export type NextLift = {
  name: string;
  /** "102.5 kg × 8", or null with nothing from last time to go on. */
  target: string | null;
  /** "up 2.5 kg", "one more rep", … */
  reason: string | null;
};

/**
 * The first lift of a template, with the target the logger will offer for
 * it (progression.ts, from the last time it was done, lighter after a
 * break). Home leads with it: what you're about to do, in numbers.
 */
export async function getNextLift(templateId: string, unit: Unit, today: string): Promise<NextLift | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("template_exercise")
    .select("exercise_id, target_sets, target_rep_range, exercise(name, equipment, mechanic, primary_muscle)")
    .eq("template_id", templateId)
    .order("position", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data?.exercise_id || !data.exercise) return null;

  const last = (await getLastPerformances([data.exercise_id]))[data.exercise_id];
  const target = last
    ? nextTarget({
        last: last.sets.map((s) => ({ weight: toDisplayWeight(s.weight_kg, unit), reps: s.reps, rpe: s.rpe })),
        range: data.target_rep_range,
        plannedSets: data.target_sets,
        lift: {
          equipment: data.exercise.equipment,
          mechanic: data.exercise.mechanic,
          primaryMuscle: data.exercise.primary_muscle,
        },
        unit,
        daysOff: daysBetween(last.session_date, today),
      })
    : null;
  return {
    name: data.exercise.name,
    target: target ? targetLabel(target, unit) : null,
    reason: target ? targetReason(target, unit) : null,
  };
}
