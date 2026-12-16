"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Signs this device out. Local scope: the session's cookies go before the
 * request to revoke it is sent, so a failed request (no signal, an Auth
 * outage) can't leave the device signed in behind a page that says it isn't.
 * Other devices stay signed in, as they should for "Sign out" on one.
 */
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  redirect("/");
}
