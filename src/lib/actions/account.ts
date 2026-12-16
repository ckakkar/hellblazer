"use server";

import { redirect } from "next/navigation";
import { FRESH_SIGN_IN_MS, getAuthedContext, signedInWithin } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";
import { revokeAppleToken } from "@/lib/apple";

export type DeleteAccountResult = {
  ok: false;
  error: string;
  signInAgain?: boolean;
  /** The sign-in asked for is Sign in with Apple, in the app (its revocation token is missing). */
  withApple?: boolean;
};

/** Whether deleting the account needs a fresh sign-in first (none in the last ten minutes). */
export async function deletionNeedsSignIn(): Promise<boolean> {
  await getAuthedContext();
  return !(await signedInWithin(FRESH_SIGN_IN_MS));
}

/**
 * Deletes the signed-in lifter's account and everything in it. Every table
 * references auth.users with ON DELETE CASCADE, so removing the auth user
 * removes their sessions, sets, programs, templates, bodyweight, profile,
 * push devices and Apple token in one step.
 *
 * Only just after signing in again: a session left open on a phone isn't
 * enough to delete everything. Sign in with Apple is revoked first, as App
 * Store rules require. On success this redirects to the landing page; it
 * only returns on failure.
 */
export async function deleteAccount(): Promise<DeleteAccountResult> {
  const { supabase, user } = await getAuthedContext();
  if (!(await signedInWithin(FRESH_SIGN_IN_MS))) {
    return { ok: false, error: "Sign in again to delete your account.", signInAgain: true };
  }
  const svc = createServiceClient();
  if (!svc) return { ok: false, error: "Account deletion isn't available right now. Try again later." };

  // Sign in with Apple is revoked first, and its outcome counts: an
  // account deleted while Apple still lists the app as signed in breaks App
  // Store rules, so a failed read or revoke stops here, with nothing deleted,
  // and the lifter can try again.
  const readApple = () =>
    svc.from("apple_token").select("refresh_token, revoked_at").eq("user_id", user.id).maybeSingle();
  const { data: apple, error: appleErr } = await readApple();
  if (appleErr) return { ok: false, error: "Couldn't delete your account. Try again." };
  // Linked to Apple, but nothing kept to revoke with (Apple's exchange failed
  // at sign-in): signing in with Apple again keeps one. Right after such a
  // sign-in that still kept none, it goes ahead, logged, rather than leave
  // the account undeletable, and the page it lands on tells the lifter how
  // to remove Fatty from their Apple ID themselves.
  const appleIdentity = user.identities?.find((i) => i.provider === "apple");
  let appleLeft = false;
  if (!apple?.refresh_token && appleIdentity) {
    const lastApple = appleIdentity.last_sign_in_at ? Date.parse(appleIdentity.last_sign_in_at) : 0;
    if (!(Date.now() - lastApple <= FRESH_SIGN_IN_MS)) {
      return {
        ok: false,
        signInAgain: true,
        withApple: true,
        error: "Sign in with Apple again first, in the Fatty app, so Fatty can be removed from your Apple ID.",
      };
    }
    console.error("Deleting an Apple-linked account with no Apple token to revoke", user.id);
    appleLeft = true;
  }
  // Revoked once only: a retry after the delete below failed finds it done
  // (revoked_at) and goes straight to the delete, never asking Apple to
  // revoke a token it already has. The mark is for that token alone: a
  // sign-in with Apple meanwhile keeps a newer one, which still needs
  // revoking. If the mark can't be written, the token's row goes instead,
  // so a retry still doesn't wait on Apple for a token already let go of
  // (it then asks for a fresh Apple sign-in, or goes ahead right after one).
  const markRevoked = async (token: string) => {
    const scoped = () =>
      svc
        .from("apple_token")
        .update({ revoked_at: new Date().toISOString() })
        .eq("user_id", user.id)
        .eq("refresh_token", token)
        .then(({ error }) => !error, () => false);
    if ((await scoped()) || (await scoped())) return;
    const dropped = await svc
      .from("apple_token")
      .delete()
      .eq("user_id", user.id)
      .eq("refresh_token", token)
      .then(({ error }) => !error, () => false);
    if (!dropped) console.error("Couldn't record the Apple revoke", user.id);
  };
  let token = apple?.refresh_token && !apple.revoked_at ? apple.refresh_token : null;
  // A newer token kept while this ran is read back after each revoke and
  // revoked too. Nothing is deleted while one might still be live: a read
  // back that fails, or a third token after two rounds (signing in with Apple
  // again and again meanwhile), stops here, and a retry revokes what's left.
  for (let round = 0; token; round++) {
    if (round === 2) {
      return {
        ok: false,
        error: "You signed in with Apple again while your account was being deleted. Nothing was deleted. Try again.",
      };
    }
    const current: string = token;
    const revoked = (await revokeAppleToken(current)) || (await revokeAppleToken(current));
    if (!revoked) {
      console.error("Apple revoke failed during account deletion", user.id);
      return {
        ok: false,
        error: "Couldn't reach Apple to sign Fatty out of your Apple ID. Nothing was deleted. Try again in a moment.",
      };
    }
    await markRevoked(current);
    const { data: again, error: againErr } = await readApple();
    if (againErr) {
      return {
        ok: false,
        error: "Couldn't check that Fatty is off your Apple ID. Nothing was deleted. Try again in a moment.",
      };
    }
    token = again?.refresh_token && !again.revoked_at && again.refresh_token !== current ? again.refresh_token : null;
  }

  // Tried twice: once Apple has let go, a delete that didn't land leaves an
  // account its owner meant to be gone. A user already gone (a retry after a
  // reply that was lost) counts as deleted.
  const remove = () =>
    svc.auth.admin.deleteUser(user.id).then(({ error }) => (error && error.status !== 404 ? error : null));
  const error = (await remove()) && (await remove());
  if (error) {
    return {
      ok: false,
      error: apple?.refresh_token
        ? "Fatty is off your Apple ID, but your account wasn't deleted. Try again: nothing else changes until it is."
        : "Couldn't delete your account. Try again.",
    };
  }

  // The session died with the user; this clears its cookies.
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  redirect(appleLeft ? "/?deleted=apple" : "/?deleted=1");
}
