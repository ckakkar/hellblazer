"use client";

import Link from "next/link";
import { format, parseISO } from "date-fns";
import { Loader2, Play, Radio, RotateCcw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { WorkoutClock } from "@/components/resume-banner";
import { StartWorkoutButton } from "@/components/program/start-workout-button";
import { repeatSession } from "@/lib/actions/sessions";
import { sendAgainIfDropped } from "@/lib/action-retry";
import { todayLocalISO } from "@/lib/local-date";
import { useLiveSession, useLiveSetCount } from "@/lib/live-workout";
import { useIPadApp } from "@/components/ipad-app";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

/** The last workout, to do again: each lift with its sets as a lifter writes them. */
export type LastWorkout = {
  id: string;
  name: string;
  date: string;
  exercises: { name: string; sets: string }[];
};

/** How many of the last workout's lifts the panel lists before "and N more". */
const SHOWN = 3;

/**
 * What Home opens on for a lifter without a program day to start (the
 * program card is it when there is one): the workout under way, else the
 * last workout to do again, else a start. Whatever you came to do is first;
 * the level reads out under it.
 */
export function NextUp({ last, className }: { last: LastWorkout | null; className?: string }) {
  const live = useLiveSession();
  const ipad = useIPadApp();
  if (live) return <UnderWay live={live} ipad={ipad} className={className} />;
  // Nothing starts on an iPad: the level leads there.
  if (ipad) return null;
  if (last) return <DoAgain last={last} className={className} />;
  return (
    <section className={cn("cy-frame p-5 [--cut:14px] sm:p-6", className)}>
      <p className="cy-label text-muted">Next</p>
      <h2 className="mt-2 text-[1.375rem] font-semibold leading-tight tracking-[-0.02em] text-text">
        Your first workout
      </h2>
      <p className="mt-1 text-[15px] text-muted">Start empty and add lifts as you go.</p>
      <StartWorkoutButton label="Start workout" variant="accent" size="lg" className="mt-5 w-full" />
    </section>
  );
}

function UnderWay({
  live,
  ipad,
  className,
}: {
  live: NonNullable<ReturnType<typeof useLiveSession>>;
  ipad: boolean;
  className?: string;
}) {
  const sets = useLiveSetCount(live.id, live.workingSets);
  return (
    // `data-live-card`: this page shows the workout, so the phone's resume
    // banner steps aside (globals.css).
    <section
      data-live-card=""
      className={cn("cy-frame p-5 [--cut:14px] [--frame:rgb(var(--accent-rgb)/0.55)] sm:p-6", className)}
    >
      <p className="cy-label tnum text-muted">
        {ipad ? "Live" : "Under way"}
        <WorkoutClock startedAt={live.startedAt} prefix=" · " />
      </p>
      <h2 className="mt-2 text-[1.375rem] font-semibold leading-tight tracking-[-0.02em] text-text">
        {live.title ?? "Workout"}
      </h2>
      <p className="tnum mt-1 text-[15px] text-muted">
        {sets} {sets === 1 ? "set" : "sets"} logged
      </p>
      <Link
        href={`/log/${live.id}`}
        prefetch
        className={cn(buttonVariants({ variant: "accent", size: "lg" }), "mt-5 w-full")}
      >
        {ipad ? <Radio className="size-4" /> : <Play className="size-4" />}
        {ipad ? "Watch live" : "Resume"}
      </Link>
    </section>
  );
}

function DoAgain({ last, className }: { last: LastWorkout; className?: string }) {
  const [pending, start] = useAction("start the workout");
  const more = last.exercises.length - SHOWN;
  return (
    <section className={cn("cy-frame p-5 [--cut:14px] sm:p-6", className)}>
      <p className="cy-label tnum text-muted">Last workout · {format(parseISO(last.date), "EEE d MMM")}</p>
      <h2 className="mt-2 text-[1.375rem] font-semibold leading-tight tracking-[-0.02em] text-text">{last.name}</h2>
      {/* What it was, as you'd write it in a notebook: the targets the
          logger offers come from these. */}
      <ol className="mt-4 space-y-1.5 border-l-2 border-signal/60 pl-3">
        {last.exercises.slice(0, SHOWN).map((ex, i) => (
          <li key={i} className="flex items-baseline gap-3 text-[15px] leading-snug">
            <span className="min-w-0 flex-1 truncate text-text">{ex.name}</span>
            {ex.sets && <span className="tnum shrink-0 text-[13px] text-muted">{ex.sets}</span>}
          </li>
        ))}
        {more > 0 && (
          <li className="text-[13px] text-muted">
            and {more} more {more === 1 ? "lift" : "lifts"}
          </li>
        )}
      </ol>
      {/* Side by side from 400pt; stacked on a narrower phone, where the
          two labels don't fit one row. */}
      <div className="mt-5 flex flex-col gap-2 min-[400px]:flex-row">
        <Button
          variant="accent"
          size="lg"
          className="min-[400px]:flex-1"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await sendAgainIfDropped(() => repeatSession({ sessionId: last.id, localDate: todayLocalISO() }));
            })
          }
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}
          Do it again
        </Button>
        <StartWorkoutButton label="Start empty" variant="secondary" size="lg" />
      </div>
    </section>
  );
}
