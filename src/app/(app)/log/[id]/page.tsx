import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import {
  getSessionDetail,
  getLastPerformances,
  getLastWorkoutDate,
  getExercisePRs,
  sessionTargets,
} from "@/lib/data/sessions";
import { getExercises, getUsualExerciseIds } from "@/lib/data/exercises";
import { getLiftNotes } from "@/lib/data/lift-notes";
import { UsualLiftsProvider } from "@/components/usual-lifts";
import { getShowRpe, getUnit } from "@/lib/settings";
import { SessionLogger } from "./session-logger";
import { getLevelBaseline } from "@/lib/data/strength";
import { LiveView } from "./live-view";
import { isIPadApp } from "@/lib/surface";
import { boardIsOver, liveBoard } from "@/lib/live-board";

export const metadata: Metadata = { title: "Workout" };

export const dynamic = "force-dynamic";

export default async function LoggerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const [{ id }, { edit }] = await Promise.all([params, searchParams]);
  const [session, exerciseLibrary, unit, exercisePRs, ipad, usual, showRpe] = await Promise.all([
    getSessionDetail(id),
    getExercises(),
    getUnit(),
    getExercisePRs(id),
    isIPadApp(),
    getUsualExerciseIds(),
    getShowRpe(),
  ]);
  // Discarded on the phone while the iPad watched.
  if (!session && ipad) redirect("/dashboard");
  if (!session) notFound();

  // The iPad watches a workout; it doesn't log one. A finished workout is
  // edited from its session page (`?edit`), as on the phone; one still under
  // way is only watched, `?edit` or not.
  if (ipad && (edit === undefined || !session.finished_at)) {
    if (boardIsOver(session.finished_at)) redirect(`/history/${id}`);
    const exerciseIds = [...new Set(session.session_exercise.map((se) => se.exercise_id))];
    const [last, liftNotes] = await Promise.all([getLastPerformances(exerciseIds, id), getLiftNotes()]);
    return (
      <LiveView
        sessionId={session.id}
        userId={session.user_id}
        title={session.title ?? "Workout"}
        startedAt={session.created_at}
        finishedAt={session.finished_at}
        durationMin={session.duration_min}
        board={liveBoard(session, sessionTargets(session), exercisePRs)}
        last={last}
        unit={unit}
        liftNotes={liftNotes}
      />
    );
  }

  const exerciseIds = [
    ...new Set(session.session_exercise.map((se) => se.exercise_id)),
  ];
  const [lastPerformances, lastWorkoutDate, liftNotes, levels] = await Promise.all([
    getLastPerformances(exerciseIds, id),
    session.finished_at ? null : getLastWorkoutDate(session),
    getLiftNotes(),
    getLevelBaseline(id, session.date, exerciseLibrary),
  ]);
  const targets = sessionTargets(session);

  return (
    <UsualLiftsProvider ids={usual}>
      <SessionLogger
        session={session}
        exerciseLibrary={exerciseLibrary}
        lastPerformances={lastPerformances}
        targets={targets}
        exercisePRs={exercisePRs}
        unit={unit}
        levels={levels}
        showRpe={showRpe}
        lastWorkoutDate={lastWorkoutDate}
        liftNotes={liftNotes}
      />
    </UsualLiftsProvider>
  );
}
