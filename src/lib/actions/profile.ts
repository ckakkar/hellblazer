"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getAuthedContext } from "@/lib/auth";
import { isAcceptedBirthday } from "@/lib/age";
import type { TablesInsert } from "@/lib/database.types";

/** A yyyy-MM-dd birthday for an age the app accepts (10 to 100). */
const birthDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => isAcceptedBirthday(d, new Date().toISOString().slice(0, 10)));

/** Both birthday columns: the exact date, and its year for older readers. */
function birthColumns(birthDate: string | null) {
  return { birth_date: birthDate, birth_year: birthDate ? Number(birthDate.slice(0, 4)) : null };
}

/**
 * Store the lifter's details: sex and birthday set the standards their
 * levels are measured against; height is for their record. Age is
 * worked out from the birthday whenever it's needed, so it stays exact.
 * `birthDate` left out means unchanged; null clears it.
 */
export async function updateProfileDetails(input: {
  displayName?: string | null;
  sex?: "male" | "female" | "other" | null;
  birthDate?: string | null;
  heightCm?: number | null;
}) {
  const v = z
    .object({
      displayName: z.string().trim().min(1).max(60).nullable().optional(),
      sex: z.enum(["male", "female", "other"]).nullable().optional(),
      birthDate: birthDateSchema.nullable().optional(),
      heightCm: z.number().min(80).max(260).nullable().optional(),
    })
    .parse(input);
  const { supabase, user } = await getAuthedContext();

  // Only what was given changes: a field left out stays as it's stored
  // (null clears it). A profile that only has a birth year keeps it.
  const row: TablesInsert<"profile"> = {
    user_id: user.id,
    ...(v.displayName !== undefined ? { display_name: v.displayName } : {}),
    ...(v.sex !== undefined ? { sex: v.sex } : {}),
    ...(v.heightCm !== undefined ? { height_cm: v.heightCm } : {}),
    ...(v.birthDate !== undefined ? birthColumns(v.birthDate) : {}),
  };
  const { error } = await supabase.from("profile").upsert(row);
  if (error) throw error;
  revalidatePath("/settings");
}

/**
 * Complete the welcome flow: the lifter's name, details and
 * (optionally) a first bodyweight entry, written in one pass.
 *
 * Every field is optional except the completion itself, someone who'd rather
 * not share their birthday still gets into the app. Stamping `onboarded_at` is what
 * stops the (app) layout bouncing them back to /welcome.
 *
 * Returns a typed result rather than throwing, so the form can say what
 * didn't save and keep the lifter on it.
 */
export async function completeOnboarding(input: {
  displayName?: string | null;
  sex?: "male" | "female" | "other" | null;
  birthDate?: string | null;
  heightCm?: number | null;
  bodyweightKg?: number | null;
  /** Client's local calendar date (YYYY-MM-DD). See {@link todayLocalISO}. */
  localDate?: string;
}): Promise<{ ok: true } | { ok: false; error: "invalid" | "save" }> {
  const parsed = z
    .object({
      displayName: z.string().trim().min(1).max(60).nullable().optional(),
      sex: z.enum(["male", "female", "other"]).nullable().optional(),
      birthDate: birthDateSchema.nullable().optional(),
      heightCm: z.number().min(80).max(260).nullable().optional(),
      bodyweightKg: z.number().min(20).max(400).nullable().optional(),
      localDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;

  const { supabase, user } = await getAuthedContext();

  // A welcome is finished once. A second form left open (another tab, the
  // app and the browser) finds it done and changes nothing, so Skip in a
  // stale form never wipes what the newer one saved.
  const { data: current, error: currentError } = await supabase
    .from("profile")
    .select("onboarded_at")
    .eq("user_id", user.id)
    .maybeSingle();
  if (currentError) return { ok: false, error: "save" };
  if (current?.onboarded_at) {
    revalidatePath("/", "layout");
    return { ok: true };
  }

  // The first bodyweight goes in before the welcome is marked done, so a
  // failed save keeps the lifter here to try again, never lets them in
  // without the weight their levels are worked out from. A retry after the
  // weight went in (and the profile didn't) finds it and adds no second one.
  if (v.bodyweightKg != null && v.localDate) {
    const { data: already, error: readError } = await supabase
      .from("bodyweight_log")
      .select("id")
      .eq("user_id", user.id)
      .eq("date", v.localDate)
      .eq("weight_kg", v.bodyweightKg)
      .limit(1);
    if (readError) return { ok: false, error: "save" };
    if (!already?.length) {
      const { error: weightError } = await supabase.from("bodyweight_log").insert({
        user_id: user.id,
        date: v.localDate,
        weight_kg: v.bodyweightKg,
      });
      if (weightError) return { ok: false, error: "save" };
    }
  }

  // What was left out stays as it is: a welcome fills details in, it
  // never clears one. The write itself only lands on a welcome not yet
  // done (onboarded_at is null), so of two forms saving at once the first
  // wins and the second changes nothing: Postgres re-checks the condition
  // on the row the first one committed.
  const details = {
    ...(v.displayName != null ? { display_name: v.displayName } : {}),
    ...(v.sex != null ? { sex: v.sex } : {}),
    ...(v.birthDate != null ? birthColumns(v.birthDate) : {}),
    ...(v.heightCm != null ? { height_cm: v.heightCm } : {}),
    onboarded_at: new Date().toISOString(),
  };
  const { data: updated, error } = await supabase
    .from("profile")
    .update(details)
    .eq("user_id", user.id)
    .is("onboarded_at", null)
    .select("user_id");
  if (error) return { ok: false, error: "save" };
  if (!updated?.length) {
    // No row yet (made here), or one already done (left alone).
    const { error: insertError } = await supabase
      .from("profile")
      .upsert({ user_id: user.id, ...details }, { onConflict: "user_id", ignoreDuplicates: true });
    if (insertError) return { ok: false, error: "save" };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
