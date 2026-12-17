import { getDeletedWorkouts, getSessionLiftRows, getSessionSummaries, liftIndex } from "@/lib/data/sessions";
import { getTemplates } from "@/lib/data/templates";
import { getExerciseStats } from "@/lib/data/exercise-stats";
import { getUnit } from "@/lib/settings";
import { HistoryIndex } from "./history-index";

export const dynamic = "force-dynamic";

/**
 * History is an index and a reader. The index (every session, by month) is
 * this layout's, so it stays put, scrolled where it was and filtered as it
 * was, while entries open: beside it from `lg`, over it on a phone (Back
 * returns to the same row). The page under it is the reader.
 */
export default async function HistoryLayout({ children }: { children: React.ReactNode }) {
  const [sessions, templates, unit, lifts, deleted, liftRows] = await Promise.all([
    getSessionSummaries(),
    getTemplates(),
    getUnit(),
    getExerciseStats(),
    getDeletedWorkouts(),
    getSessionLiftRows(),
  ]);
  const sessionLifts = liftIndex(liftRows, sessions);

  return (
    <HistoryIndex
      sessions={sessions}
      templates={templates.map((t) => ({ id: t.id, name: t.name }))}
      lifts={lifts
        .map((l) => ({ id: l.exercise_id, name: l.exercise_name }))
        .sort((a, b) => a.name.localeCompare(b.name))}
      sessionLifts={sessionLifts}
      deleted={deleted}
      unit={unit}
    >
      {children}
    </HistoryIndex>
  );
}
