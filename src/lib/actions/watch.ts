"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getAuthedContext } from "@/lib/auth";
import { hashWatchToken, newWatchToken } from "@/lib/watch/token";

/** Tokens kept per lifter and kind; a reinstall mints a new one and strands the old. */
const KEEP = 3;

/**
 * A new device token for the signed-in lifter; the raw token is never stored
 * server-side. Two kinds, from the iPhone app's DeviceSync:
 *   watch  handed to the paired Apple Watch, which uses it for /api/watch
 *   phone  kept by the iPhone itself, so a silent push can have it fetch a
 *          fresh widget snapshot from /api/device/snapshot
 */
async function mint(kind: "watch" | "phone"): Promise<{ token: string; userId: string }> {
  const { supabase, user } = await getAuthedContext();
  const token = newWatchToken();
  const { data: created, error } = await supabase
    .from("watch_link")
    .insert({ user_id: user.id, token_hash: hashWatchToken(token), kind })
    .select("id")
    .single();
  if (error) throw error;

  // The oldest past KEEP stop working before the new token is handed over:
  // if they can't be retired, the new one is withdrawn (it was never given
  // out) and the link fails, to be tried again, rather than leave more
  // devices able to read and write the account than it should.
  const retire = async () => {
    const { data: links, error: listError } = await supabase
      .from("watch_link")
      .select("id")
      .eq("user_id", user.id)
      .eq("kind", kind)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (listError) throw listError;
    const stale = (links ?? []).slice(KEEP).map((link) => link.id);
    if (stale.length === 0) return;
    const { error: deleteError } = await supabase.from("watch_link").delete().in("id", stale);
    if (deleteError) throw deleteError;
  };
  try {
    await retire();
  } catch (e) {
    await supabase.from("watch_link").delete().eq("id", created.id).then(
      () => {},
      () => {},
    );
    throw e;
  }
  revalidatePath("/settings");
  return { token, userId: user.id };
}

export async function linkWatch() {
  return mint("watch");
}

export async function linkPhone() {
  return mint("phone");
}

/**
 * Revokes one token (a watch's or a phone's): it stops working at once.
 * Throws when the delete doesn't land, so a caller can try again rather than
 * forget a token that still works.
 */
export async function unlinkWatch(input: { token: string }) {
  const { token } = z.object({ token: z.string().min(32).max(128) }).parse(input);
  const { supabase } = await getAuthedContext();
  const { error } = await supabase.from("watch_link").delete().eq("token_hash", hashWatchToken(token));
  if (error) throw error;
}

/**
 * Revokes every device token on the account, for a lost phone or watch:
 * each stops working at once, and a device still in hand links again from
 * Profile.
 */
export async function unlinkAllDevices() {
  const { supabase, user } = await getAuthedContext();
  const { error } = await supabase.from("watch_link").delete().eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/settings");
}
