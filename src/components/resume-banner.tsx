"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2, Play, X } from "lucide-react";
import { discardSession } from "@/lib/actions/sessions";
import type { ActiveSession } from "@/lib/data/sessions";
import { formatElapsed, STALE_CLOCK_MS } from "@/lib/workout-clock";
import { cn } from "@/lib/utils";
import { useAction } from "@/lib/use-action";
import { useLiveSetCount } from "@/lib/live-workout";

/**
 * Now, once a second. The first value is the clock where it renders: the
 * server's, in the page's HTML, so a workout's time is there from the first
 * paint instead of appearing (or reading 0:00) until the page wakes up. Text
 * made from it sits in an element with `suppressHydrationWarning`: the
 * phone's clock is a moment on from the server's, and the first tick puts it
 * right.
 */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/**
 * The workout's running clock, ticking once a second (see useNow), or null
 * for a session left open so long it isn't a workout any more.
 */
export function useElapsed(startedAt: string): string | null {
  const ms = useNow() - new Date(startedAt).getTime();
  // A phone whose clock runs a little behind the server's reads 0:00, not
  // nothing: the page has the same shape on both.
  return ms <= STALE_CLOCK_MS ? formatElapsed(ms) : null;
}

/** The running clock as text, in the accent ink. */
export function WorkoutClock({ startedAt, prefix }: { startedAt: string; prefix?: string }) {
  const elapsed = useElapsed(startedAt);
  if (!elapsed) return null;
  return (
    <>
      {prefix}
      <span className="text-accent-ink" suppressHydrationWarning>
        {elapsed}
      </span>
    </>
  );
}

export function ResumeBanner({ session }: { session: ActiveSession }) {
  const pathname = usePathname();
  const [pending, start] = useAction("discard the workout");
  const [confirming, setConfirming] = useState(false);
  const elapsed = useElapsed(session.startedAt);
  const sets = useLiveSetCount(session.id, session.workingSets);

  // Don't nag while you're already in that workout.
  if (pathname === `/log/${session.id}`) return null;

  const discard = () =>
    start(async () => void (await discardSession({ id: session.id })));

  return (
    <div
      className={cn(
        "hb-resume cy-frame mb-6 flex items-center gap-3 py-3 pl-4 pr-2 [--cut:12px] [--frame:rgb(var(--accent-rgb)/0.5)] max-[359px]:gap-2.5",
        // From `md` the sidebar carries a workout under way; the banner is left
        // for one forgotten for hours, which the sidebar doesn't show. On a
        // phone it also steps aside for a program card showing the workout
        // (`data-live-card`, in globals.css).
        !session.stale && "md:hidden",
      )}
    >
      <span className="size-2 shrink-0 bg-accent shadow-[0_0_8px_rgb(var(--accent-rgb)/0.9)]" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium text-text">
          {session.title ?? "Workout"}
        </div>
        <div className="tnum truncate text-[13px] text-muted">
          {elapsed ? (
            <>
              <span className="text-accent-ink" suppressHydrationWarning>
                {elapsed}
              </span>
              , {sets} {sets === 1 ? "set" : "sets"} logged
            </>
          ) : (
            <>
              In progress, {sets} {sets === 1 ? "set" : "sets"} logged
            </>
          )}
        </div>
      </div>
      {confirming ? (
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={discard}
            disabled={pending}
            className="cy-cut inline-flex h-9 items-center gap-1 bg-danger/10 px-3 text-[14px] font-medium text-danger [--cut:7px]"
          >
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : null}
            Discard
          </button>
          <button
            onClick={() => setConfirming(false)}
            aria-label="Keep workout"
            className="hb-hit flex size-9 items-center justify-center rounded-[3px] text-muted hover:text-text active:text-text"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <>
          {/* Prefetched in full: mid-workout, this is the way back to the
              logger from every other tab, so it opens at once. */}
          <Link
            href={`/log/${session.id}`}
            prefetch
            data-shard-title={session.title ?? undefined}
            className="hb-hit inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[2px] bg-accent px-3.5 text-[13px] font-semibold uppercase tracking-[0.06em] text-on-accent active:opacity-80 max-[359px]:w-11 max-[359px]:justify-center max-[359px]:px-0"
          >
            <Play className="size-3.5" />
            {/* On the narrowest phones the title needs the room more. */}
            <span className="max-[359px]:sr-only">Resume</span>
          </Link>
          <button
            onClick={() => setConfirming(true)}
            aria-label="Discard workout"
            className="flex size-9 shrink-0 items-center justify-center rounded-[3px] text-muted hover:text-danger active:text-danger"
          >
            <X className="size-4" />
          </button>
        </>
      )}
    </div>
  );
}
