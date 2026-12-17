"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchField } from "@/components/ui/search-field";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ConfirmIconButton } from "@/components/ui/confirm-icon-button";
import { Sheet } from "@/components/ui/sheet";
import { PageHeader } from "@/components/ui/page-header";
import { LibraryTabs } from "@/components/nav/library-tabs";
import { cn } from "@/lib/utils";
import {
  MUSCLE_CHART_ORDER,
  MUSCLE_LABEL,
  MUSCLES,
  EQUIPMENT_OPTIONS,
  MECHANIC_OPTIONS,
  type Muscle,
} from "@/lib/muscles";
import type { Exercise } from "@/lib/data/exercises";
import { getExerciseGuide } from "@/lib/exercise-guides";
import { matchesExercise } from "@/lib/exercise-search";
import {
  createCustomExercise,
  deleteCustomExercise,
  restoreCustomExercise,
} from "@/lib/actions/exercises";
import { useAction } from "@/lib/use-action";
import { showNotice } from "@/lib/notice";
import { Collapse } from "@/components/ui/collapse";
import { LiftNote, useLiftNotes } from "@/components/lift-note";
import type { LiftNotes } from "@/lib/data/lift-notes";

export function ExercisesBrowser({
  exercises,
  createName = null,
  liftNotes = {},
  userId,
}: {
  exercises: Exercise[];
  createName?: string | null;
  /** The lifter's own notes on movements, by exercise id. */
  liftNotes?: LiftNotes;
  userId: string;
}) {
  const { notes, unsaved, save: setNote } = useLiftNotes(liftNotes, userId);
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<string>("all");
  const [creating, setCreating] = useState(createName !== null);
  // One how-to open at a time, held here rather than per row so opening a
  // movement in one muscle group closes whatever was open in another.
  const [openId, setOpenId] = useState<string | null>(null);
  const [pending, start] = useAction("delete the exercise");

  const groups = useMemo(() => {
    const s = q.trim().toLowerCase();
    const filtered = exercises.filter((e) => {
      if (muscle !== "all" && e.primary_muscle !== muscle) return false;
      return matchesExercise(e, s);
    });
    return MUSCLE_CHART_ORDER.map((m) => ({
      muscle: m,
      items: filtered.filter((e) => e.primary_muscle === m),
    })).filter((g) => g.items.length > 0);
  }, [exercises, q, muscle]);

  return (
    <div>
      <PageHeader
        title="Exercises"
        subtitle="Every movement, grouped by the muscle it trains. Tap one for how to do it, or to keep a note on it."
        stat={{ value: exercises.length, label: "movements" }}
        action={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            New exercise
          </Button>
        }
      />
      <LibraryTabs className="-mt-2 mb-8" />

      <div className="mb-8 flex flex-col gap-2 sm:flex-row">
        <SearchField value={q} onValueChange={setQ} placeholder="Search exercises" className="flex-1" />
        <Select
          value={muscle}
          onChange={(e) => setMuscle(e.target.value)}
          aria-label="Filter by muscle"
          className="sm:w-52"
        >
          <option value="all">All muscles</option>
          {MUSCLE_CHART_ORDER.map((m) => (
            <option key={m} value={m}>
              {MUSCLE_LABEL[m]}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-start">
        {groups.map((g) => (
          <section key={g.muscle}>
            <h2 className="cy-label mb-2 flex items-center justify-between px-4 text-[11px] text-muted">
              <span>{MUSCLE_LABEL[g.muscle]}</span>
              <span className="tnum text-muted">{g.items.length}</span>
            </h2>
            <Card className="divide-y divide-text/[0.06] overflow-hidden">
              {g.items.map((e) => (
                <ExerciseRow
                  key={e.id}
                  exercise={e}
                  note={notes[e.id] ?? null}
                  noteUnsaved={unsaved.has(e.id)}
                  onNote={setNote}
                  open={openId === e.id}
                  onToggle={() =>
                    setOpenId((cur) => (cur === e.id ? null : e.id))
                  }
                  deleting={pending}
                  onDelete={() =>
                    start(async () => {
                      const { retired } = await deleteCustomExercise({ id: e.id });
                      if (retired) {
                        showNotice(`${e.name} is in your workouts, so it's retired instead: kept in History, out of the pickers.`);
                      }
                    })
                  }
                  onRestore={() => start(async () => void (await restoreCustomExercise({ id: e.id })))}
                />
              ))}
            </Card>
          </section>
        ))}
        {groups.length === 0 && (
          <p className="py-10 text-center text-[15px] text-muted">
            No exercises match your search.
          </p>
        )}
      </div>

      <CreateExerciseSheet
        open={creating}
        onClose={() => setCreating(false)}
        initialName={createName ?? ""}
      />
    </div>
  );
}

/**
 * One exercise row, with its how-to and the lifter's own note on it as a
 * disclosure underneath (a custom exercise has no how-to, only the note).
 *
 * The toggle is a button covering only the name and meta, never the whole row:
 * the custom tag and delete control sit outside it, since nesting
 * interactive elements inside a button is invalid and breaks keyboard use.
 */
function ExerciseRow({
  exercise: e,
  note,
  noteUnsaved,
  onNote,
  open,
  onToggle,
  deleting,
  onDelete,
  onRestore,
}: {
  exercise: Exercise;
  note: string | null;
  noteUnsaved: boolean;
  onNote: (exerciseId: string, note: string | null) => void;
  open: boolean;
  onToggle: () => void;
  deleting: boolean;
  onDelete: () => void;
  onRestore: () => void;
}) {
  const guide = getExerciseGuide(e.name);
  const guideId = `guide-${e.id}`;

  const meta = (
    <>
      <div className="flex items-center gap-1.5">
        <span className="truncate text-[15px] text-text">{e.name}</span>
        <ChevronDown
          aria-hidden
          className={cn(
            "size-3.5 shrink-0 text-muted transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </div>
      <p className="tnum mt-0.5 truncate text-[13px] text-muted">
        {[
          e.mechanic ? e.mechanic.charAt(0).toUpperCase() + e.mechanic.slice(1) : null,
          e.equipment,
          e.default_rep_range ? `${e.default_rep_range} reps` : null,
        ]
          .filter(Boolean)
          .join(", ")}
      </p>
    </>
  );

  return (
    <div>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={guideId}
          className="-my-1 min-w-0 flex-1 rounded-lg py-1 text-left transition-[color,opacity] hover:text-text active:opacity-60"
        >
          {meta}
        </button>
        <div className="flex shrink-0 items-center gap-2">
          {e.secondary_muscles.length > 0 && (
            <span className="hidden text-[13px] text-muted sm:inline">
              {e.secondary_muscles.map((m) => MUSCLE_LABEL[m]).join(", ")}
            </span>
          )}
          {e.user_id && e.archived_at ? (
            // Retired: kept for its history, out of the pickers.
            <>
              <Badge>Retired</Badge>
              <Button variant="ghost" size="sm" disabled={deleting} onClick={onRestore}>
                Bring back
              </Button>
            </>
          ) : e.user_id ? (
            <>
              <Badge>Custom</Badge>
              <ConfirmIconButton
                label="Delete exercise"
                confirmLabel="Tap again to delete exercise"
                disabled={deleting}
                onConfirm={onDelete}
              />
            </>
          ) : null}
        </div>
      </div>
      <Collapse open={open} id={guideId} className="px-4 pb-4">
        {guide && (
          <p className="rounded-xl bg-text/[0.04] px-3.5 py-3 text-[14px] leading-[1.55] text-muted">
            {guide}
          </p>
        )}
        <LiftNote
          exerciseId={e.id}
          exerciseName={e.name}
          note={note}
          unsaved={noteUnsaved}
          onSave={onNote}
          className={guide ? "mt-3" : undefined}
        />
      </Collapse>
    </div>
  );
}

function CreateExerciseSheet({
  open,
  onClose,
  initialName = "",
}: {
  open: boolean;
  onClose: () => void;
  /** Filled in from a picker's search that found nothing. */
  initialName?: string;
}) {
  const [pending, start] = useAction("save the exercise");
  const [name, setName] = useState(initialName);
  const [primary, setPrimary] = useState<Muscle>("chest");
  const [secondary, setSecondary] = useState<Set<Muscle>>(new Set());
  const [mechanic, setMechanic] = useState<string>("");
  const [equipment, setEquipment] = useState<string>("");
  const [repRange, setRepRange] = useState("");

  function reset() {
    setName("");
    setPrimary("chest");
    setSecondary(new Set());
    setMechanic("");
    setEquipment("");
    setRepRange("");
  }

  function submit() {
    if (!name.trim()) return;
    start(async () => {
      await createCustomExercise({
        name: name.trim(),
        primaryMuscle: primary,
        secondaryMuscles: [...secondary],
        mechanic: (mechanic || null) as never,
        equipment: (equipment || null) as never,
        defaultRepRange: repRange.trim() || null,
      });
      reset();
      onClose();
    });
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New custom exercise"
      footer={
        <Button
          onClick={submit}
          disabled={pending || !name.trim()}
          className="w-full"
          size="lg"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          Create exercise
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-4 p-4">
        <Field label="Name">
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Meadows Row"
          />
        </Field>
        <Field label="Primary muscle">
          <Select
            value={primary}
            onChange={(e) => setPrimary(e.target.value as Muscle)}
          >
            {MUSCLES.map((m) => (
              <option key={m} value={m}>
                {MUSCLE_LABEL[m]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Secondary muscles">
          <div className="flex flex-wrap gap-1.5">
            {MUSCLES.filter((m) => m !== primary).map((m) => {
              const active = secondary.has(m);
              return (
                <button
                  key={m}
                  onClick={() =>
                    setSecondary((prev) => {
                      const next = new Set(prev);
                      if (next.has(m)) next.delete(m);
                      else next.add(m);
                      return next;
                    })
                  }
                  className={cn(
                    "h-8 rounded-[3px] px-3 text-[13px] font-medium transition-colors",
                    active ? "bg-text text-bg" : "bg-surface-2 text-muted hover:text-text",
                  )}
                >
                  {MUSCLE_LABEL[m]}
                </button>
              );
            })}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mechanic">
            <Select
              value={mechanic}
              onChange={(e) => setMechanic(e.target.value)}
            >
              <option value="">-</option>
              {MECHANIC_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Equipment">
            <Select
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
            >
              <option value="">-</option>
              {EQUIPMENT_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Default rep range">
          <Input
            value={repRange}
            onChange={(e) => setRepRange(e.target.value)}
            placeholder="e.g. 8-12"
          />
        </Field>
      </div>
    </Sheet>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid grid-cols-1 gap-1.5">
      <span className="text-xs font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}
