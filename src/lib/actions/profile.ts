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
    // A weight needs its day (the lifter's local date): refused, never
    // quietly dropped.
    .refine((d) => d.bodyweightKg == null || d.localDate != null)
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;

  const { supabase } = await getAuthedContext();

  // One transaction (complete_onboarding): the details, the completion
  // stamp and the first weigh-in commit together or not at all, so a
  // request that dies halfway leaves either the whole welcome or none of
  // it. A welcome already done (another form, or this one's lost reply)
  // changes nothing and comes back false, which is still a success here.
  // A detail left out stays as it is.
  const weighIn = v.bodyweightKg != null && v.localDate ? { kg: v.bodyweightKg, day: v.localDate } : null;
  const { error } = await supabase.rpc("complete_onboarding", {
    ...(v.displayName != null ? { p_display_name: v.displayName } : {}),
    ...(v.sex != null ? { p_sex: v.sex } : {}),
    ...(v.birthDate != null ? { p_birth_date: v.birthDate } : {}),
    ...(v.heightCm != null ? { p_height_cm: v.heightCm } : {}),
    ...(weighIn ? { p_weight_kg: weighIn.kg, p_weigh_date: weighIn.day } : {}),
  });
  if (error) return { ok: false, error: "save" };

  revalidatePath("/", "layout");
  return { ok: true };
}
