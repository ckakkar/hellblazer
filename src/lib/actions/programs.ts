"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { getAuthedContext } from "@/lib/auth";
import { getTimeZone, getToday } from "@/lib/settings";
import { dateInTimeZone } from "@/lib/local-date";
import type { TablesUpdate } from "@/lib/database.types";
import { countedWorkouts, readPauses, type Pause } from "@/lib/program-week";
import { APPEND } from "@/lib/positions";
import { nudgeWidgets } from "@/lib/widget-push";

export async function createProgram(input: {
  name: string;
  durationWeeks: number;
  startDate?: string | null;
  templateIds: string[];
  setActive: boolean;
}): Promise<{ id: string }> {
  const v = z
    .object({
      name: z.string().min(1).max(120),
      durationWeeks: z.number().int().min(1).max(52),
      startDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .optional(),
      templateIds: z.array(z.string().uuid()).max(14),
      setActive: z.boolean(),
    })
    .parse(input);
  const { supabase } = await getAuthedContext();

  // One transaction (create_program): switching the active program, the
  // program and its days all land together.
  const { data: id, error } = await supabase.rpc("create_program", {
    p_name: v.name,
    p_duration_weeks: v.durationWeeks,
    // Generated arg types can't say "nullable"; null means not started yet.
    p_start_date: (v.startDate ?? null) as string,
    p_template_ids: v.templateIds,
    p_set_active: v.setActive,
  });
  if (error) throw error;

  revalidatePath("/programs");
  revalidatePath("/dashboard");
  return { id };
}

export async function updateProgram(input: {
  id: string;
  name?: string;
  durationWeeks?: number;
  startDate?: string | null;
  notes?: string | null;
}) {
  const v = z
    .object({
      id: z.string().uuid(),
      name: z.string().min(1).max(120).optional(),
      durationWeeks: z.number().int().min(1).max(52).optional(),
      startDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .optional(),
      notes: z.string().max(2000).nullable().optional(),
    })
    .parse(input);
  const { supabase } = await getAuthedContext();
  const patch: TablesUpdate<"program"> = {};
  if (v.name !== undefined) patch.name = v.name;
  if (v.durationWeeks !== undefined) patch.duration_weeks = v.durationWeeks;
  if (v.startDate !== undefined) {
    // A new start re-anchors the block: earlier pauses and a restart no
    // longer mean anything against it (program-week.ts).
    patch.start_date = v.startDate;
    patch.pauses = [];
    patch.restarted_at = null;
  }
  if (v.notes !== undefined) patch.notes = v.notes;
  const { error } = await supabase.from("program").update(patch).eq("id", v.id);
  if (error) throw error;
  revalidatePath("/programs");
  revalidatePath(`/programs/${v.id}`);
  revalidatePath("/dashboard");
}

export async function setActiveProgram(input: { id: string; active: boolean }) {
  const v = z
    .object({ id: z.string().uuid(), active: z.boolean() })
    .parse(input);
  const { supabase, user } = await getAuthedContext();
  const { data: program, error: readError } = await supabase
    .from("program")
    .select("id")
    .eq("id", v.id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (readError) throw readError;
  if (!program) throw new Error("Program not found");
  // One step (set_active_program), so switching never leaves no program
  // active. Starting a program with no start date begins it today.
  const { error } = await supabase.rpc("set_active_program", {
    p_id: v.id,
    p_active: v.active,
    p_today: await getToday(),
  });
  if (error) throw error;
  await nudgeWidgets(supabase, user.id);
  revalidatePath("/programs");
  revalidatePath(`/programs/${v.id}`);
  revalidatePath("/dashboard");
}

/** Skip today's programmed day: advances the rotation without a logged session. */
export async function skipWorkout(input: { programDayId: string }) {
  const { programDayId } = z
    .object({ programDayId: z.string().uuid() })
    .parse(input);
  const { supabase, user } = await getAuthedContext();
  const { data: pd, error: readError } = await supabase
    .from("program_day")
    .select("program_id")
    .eq("id", programDayId)
    .maybeSingle();
  if (readError) throw readError;
  if (!pd) throw new Error("Program day not found");
  const { error } = await supabase.from("program_skip").insert({
    user_id: user.id,
    program_id: pd.program_id,
    program_day_id: programDayId,
    // The lifter's day, not the DB's UTC current_date, so a skip lands in
    // the same program week as the sessions around it.
    date: await getToday(),
  });
  if (error) throw error;
  await nudgeWidgets(supabase, user.id);
  revalidatePath("/programs");
  revalidatePath(`/programs/${pd.program_id}`);
  revalidatePath("/dashboard");
  revalidatePath("/log");
}

/**
 * Pause a program for a while (injury, travel, a rest day). The week counter
 * freezes at this instant: `paused_at` is stamped, and progress is computed
 * as of that moment until the block is resumed.
 */
export async function pauseProgram(input: { id: string }) {
  const { id } = z.object({ id: z.string().uuid() }).parse(input);
  const { supabase, user } = await getAuthedContext();
  const { data: p, error: readErr } = await supabase
    .from("program")
    .select("paused_at, start_date")
    .eq("id", id)
    .maybeSingle();
  // A read that failed isn't "already paused": it fails, so the lifter hears.
  if (readErr) throw readErr;
  if (!p || p.paused_at) return; // already paused / missing
  const { error } = await supabase
    .from("program")
    .update({ paused_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
  await nudgeWidgets(supabase, user.id);
  revalidatePath("/programs");
  revalidatePath(`/programs/${id}`);
  revalidatePath("/dashboard");
  revalidatePath("/log");
}

/**
 * Resume a paused program. The block picks up exactly where it left off: the
 * start date is shifted forward by however long it was paused, so the same
 * week and next-workout are restored (rather than the pause silently burning
 * training days).
 */
export async function resumeProgram(input: { id: string }) {
  const { id } = z.object({ id: z.string().uuid() }).parse(input);
  const { supabase, user } = await getAuthedContext();
  const { data: p, error: readErr } = await supabase
    .from("program")
    .select("paused_at, start_date, pauses")
    .eq("id", id)
    .maybeSingle();
  if (readErr) throw readErr;
  if (!p || !p.paused_at) return; // not paused

  const patch: TablesUpdate<"program"> = { paused_at: null };
  if (p.start_date) {
    // Calendar days in the lifter's timezone, matching start_date.
    const tz = await getTimeZone();
    const pausedForDays = Math.max(
      0,
      differenceInCalendarDays(
        parseISO(dateInTimeZone(new Date(), tz)),
        parseISO(dateInTimeZone(new Date(p.paused_at), tz)),
      ),
    );
    if (pausedForDays > 0) {
      patch.start_date = format(
        addDays(parseISO(p.start_date), pausedForDays),
        "yyyy-MM-dd",
      );
      // And the pause itself, so what was done before it keeps counting in
      // the week it was done in (program-week.ts).
      const pause: Pause = { at: dateInTimeZone(new Date(p.paused_at), tz), days: pausedForDays };
      patch.pauses = [...readPauses(p.pauses), pause];
    }
  }
  const { error } = await supabase.from("program").update(patch).eq("id", id);
  if (error) throw error;
  await nudgeWidgets(supabase, user.id);
  revalidatePath("/programs");
  revalidatePath(`/programs/${id}`);
  revalidatePath("/dashboard");
  revalidatePath("/log");
}

/**
 * Roll back the most recent advance in the program: undoes the last skip, or
 * deletes the last workout that counted (to Recently deleted, where it can
 * be restored for 30 days). Used by the "Roll back a day" control, which
 * names the advance it showed (and asked about): if the newest is another
 * one now (a workout finished on another device since, say), nothing is
 * touched and it says so ("changed"), so a workout is never deleted
 * without being asked about.
 */
export async function rollbackLastDay(input: {
  programId: string;
  expected: { kind: "skip" | "session"; id: string };
}): Promise<{ removed: "skip" | "session" | "none" | "changed" }> {
  const { programId, expected } = z
    .object({
      programId: z.string().uuid(),
      expected: z.object({ kind: z.enum(["skip", "session"]), id: z.string().uuid() }),
    })
    .parse(input);
  const { supabase, user } = await getAuthedContext();

  const [{ data: lastSkip, error: skipErr }, { data: lastSession, error: sessErr }] = await Promise.all([
    supabase
      .from("program_skip")
      .select("id, created_at")
      .eq("program_id", programId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("v_session_summary")
      .select("session_id, created_at")
      .eq("program_id", programId)
      .gt("working_sets", 0)
      .or(countedWorkouts())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  // Not knowing what's newest is no basis for deleting anything.
  if (skipErr) throw skipErr;
  if (sessErr) throw sessErr;
  const skipTime = lastSkip ? new Date(lastSkip.created_at).getTime() : -1;
  const sessTime = lastSession?.created_at ? new Date(lastSession.created_at).getTime() : -1;
  if (skipTime < 0 && sessTime < 0) return { removed: "none" };
  const newest =
    skipTime >= sessTime
      ? { kind: "skip" as const, id: lastSkip!.id }
      : { kind: "session" as const, id: lastSession!.session_id! };
  if (newest.kind !== expected.kind || newest.id !== expected.id) return { removed: "changed" };

  // Only reported once the row is really gone: a refused delete (an error,
  // or RLS matching nothing) throws, and the control says it didn't happen.
  let removed: "skip" | "session";
  if (newest.kind === "skip") {
    const { data, error } = await supabase.from("program_skip").delete().eq("id", newest.id).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("The skip wasn't removed");
    removed = "skip";
  } else {
    // To Recently deleted, with its exercises and sets (trash_session).
    const { error } = await supabase.rpc("trash_session", { p_session: newest.id });
    if (error) throw error;
    removed = "session";
  }

  await nudgeWidgets(supabase, user.id);
  revalidatePath("/programs");
  revalidatePath(`/programs/${programId}`);
  revalidatePath("/dashboard");
  revalidatePath("/history", "layout");
  revalidatePath("/progress");
  revalidatePath("/log");
  return { removed };
}

/** Restart the block from week 1 (start date = today). Keeps logged sessions. */
export async function resetProgram(input: { id: string }) {
  const { id } = z.object({ id: z.string().uuid() }).parse(input);
  const { supabase, user } = await getAuthedContext();
  // A restart clears skips too, or old skips (dated today) would advance
  // the fresh week-1 rotation before it even begins; and it stamps the
  // moment, so a workout done earlier today doesn't count either. One
  // transaction (restart_program), so it can't half happen.
  const { error } = await supabase.rpc("restart_program", { p_id: id, p_today: await getToday() });
  if (error) throw error;
  await nudgeWidgets(supabase, user.id);
  revalidatePath(`/programs/${id}`);
  revalidatePath("/programs");
  revalidatePath("/dashboard");
}

export async function deleteProgram(input: { id: string }) {
  const { id } = z.object({ id: z.string().uuid() }).parse(input);
  const { supabase, user } = await getAuthedContext();
  const { error } = await supabase.from("program").delete().eq("id", id);
  if (error) throw error;
  await nudgeWidgets(supabase, user.id);
  revalidatePath("/programs");
  revalidatePath("/dashboard");
}

export async function addProgramDay(input: {
  programId: string;
  templateId: string;
}) {
  const v = z
    .object({ programId: z.string().uuid(), templateId: z.string().uuid() })
    .parse(input);
  const { supabase, user } = await getAuthedContext();
  const { error } = await supabase.from("program_day").insert({
    user_id: user.id,
    program_id: v.programId,
    template_id: v.templateId,
    // After the last day, placed under a lock (append_position).
    position: APPEND,
  });
  if (error) throw error;
  revalidatePath(`/programs/${v.programId}`);
}

export async function removeProgramDay(input: {
  id: string;
  programId: string;
}) {
  const v = z
    .object({ id: z.string().uuid(), programId: z.string().uuid() })
    .parse(input);
  const { supabase } = await getAuthedContext();
  const { error } = await supabase.from("program_day").delete().eq("id", v.id);
  if (error) throw error;
  revalidatePath(`/programs/${v.programId}`);
}

export async function moveProgramDay(input: {
  id: string;
  programId: string;
  direction: "up" | "down";
}) {
  const v = z
    .object({
      id: z.string().uuid(),
      programId: z.string().uuid(),
      direction: z.enum(["up", "down"]),
    })
    .parse(input);
  const { supabase } = await getAuthedContext();
  // Both rows move in one transaction (move_program_day).
  const { error } = await supabase.rpc("move_program_day", {
    p_id: v.id,
    p_direction: v.direction,
  });
  if (error) throw error;
  revalidatePath(`/programs/${v.programId}`);
}
