import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type Profile = Database["public"]["Tables"]["profile"]["Row"];

export async function getProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profile").select("*").maybeSingle();
  if (error) throw error;
  return data ?? null;
}

/**
 * What the app shell needs on every page: whether the welcome flow is done,
 * and the name to show in the menu. A narrow read, since the (app) layout
 * runs it on every navigation. A missing profile row (a brand-new sign-in)
 * counts as not onboarded.
 */
export type ShellProfile = {
  onboarded: boolean;
  displayName: string | null;
};

export async function getShellProfile(): Promise<ShellProfile> {
  const supabase = await createClient();
  const { data } = await supabase.from("profile").select("onboarded_at, display_name").maybeSingle();
  return {
    onboarded: Boolean(data?.onboarded_at),
    displayName: data?.display_name ?? null,
  };
}
