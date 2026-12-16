"use client";

import { useOptimistic, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  Loader2,
  Plus,
  Power,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { PageHeader } from "@/components/ui/page-header";
import { ProgramProgressCard } from "@/components/program/program-progress-card";
import { StartWorkoutButton } from "@/components/program/start-workout-button";
import {
  PauseResumeButton,
  RollbackButton,
} from "@/components/program/program-controls";
import { DayPreview } from "@/components/program/day-preview";
import { cn } from "@/lib/utils";
import type { ProgramProgress, ProgramWithDays } from "@/lib/data/programs";
import type { TemplateWithExercises } from "@/lib/data/templates";
import type { ActiveSession } from "@/lib/data/sessions";
import type { Exercise } from "@/lib/data/exercises";
import {
  addProgramDay,
  deleteProgram,
  moveProgramDay,
  removeProgramDay,
  resetProgram,
  setActiveProgram,
  updateProgram,
} from "@/lib/actions/programs";
import { useAction } from "@/lib/use-action";
import { useIPadApp } from "@/components/ipad-app";
import { useListGlide } from "@/components/ui/use-list-glide";

const DURATIONS = [4, 6, 8, 12, 16];

export function ProgramDetail({
  program,
  progress,
  activeSession,
  templates,
  exercises,
}: {
  program: ProgramWithDays;
  progress: ProgramProgress;
  activeSession: ActiveSession | null;
  templates: TemplateWithExercises[];
  exercises: Exercise[];
}) {
  const [pending, start] = useAction("save the change");
  const [picker, setPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [previewDayId, setPreviewDayId] = useState<string | null>(null);
  const ipad = useIPadApp();
  // Moves and removals show at once; a failed one puts the list back.
  const [days, applyDays] = useOptimistic<ProgramDay[], DayEdit>(program.program_day, editDays);
  const dayList = useRef<HTMLUListElement>(null);
  useListGlide(dayList, days.map((d) => d.id).join());
  const previewDay = days.find((d) => d.id === previewDayId) ?? null;
  const previewTemplate = previewDay
    ? templates.find((t) => t.id === previewDay.template_id) ?? null
    : null;

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        href="/programs"
        transitionTypes={["nav-back"]}
        className="-ml-1 mb-3 hidden h-9 items-center gap-1 rounded-[3px] pl-1 pr-3 text-[15px] text-muted transition-colors hover:text-text md:inline-flex"
      >
        <ArrowLeft className="size-4" />
        Programs
      </Link>

      <PageHeader
        stat={{ value: days.length, label: days.length === 1 ? "training day" : "training days" }}
        title={
          // A textarea so a long name wraps instead of clipping; it sizes to
          // its content where supported, and Enter commits rather than
          // inserting a newline.
          <textarea
            defaultValue={program.name}
            aria-label="Program name"
            rows={2}
            data-display
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => {
              const val = e.target.value.trim();
              if (val && val !== program.name)
                start(async () => {
                  await updateProgram({ id: program.id, name: val });
                });
            }}
            className="block w-full min-w-0 resize-none overflow-hidden bg-transparent text-[2rem] font-bold leading-[1.08] tracking-[-0.03em] text-text [field-sizing:content] focus:outline-none sm:text-[2.5rem]"
          />
        }
      />

      <ProgramProgressCard progress={progress} activeSession={activeSession} ipad={ipad} />

      {/* Day-to-day controls: pause the block, or roll back the last advance */}
      {program.start_date && !progress.isCompleted && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <PauseResumeButton
            programId={program.id}
            isPaused={progress.isPaused}
            size="sm"
          />
          {progress.lastAdvance && (
            <RollbackButton
              programId={program.id}
              lastAdvance={progress.lastAdvance}
            />
          )}
          {progress.skipsThisWeek > 0 && (
            <span className="text-xs text-muted">
              {progress.skipsThisWeek} skipped this week
            </span>
          )}
        </div>
      )}

      {/* Block settings */}
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Block settings</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5">
          <div className="grid grid-cols-1 gap-1.5">
            <span className="text-xs font-medium text-muted">Run it for</span>
            <div className="flex flex-wrap items-center gap-2">
              {DURATIONS.map((w) => (
                <button
                  key={w}
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      await updateProgram({
                        id: program.id,
                        durationWeeks: w,
                      });
                    })
                  }
                  className={cn(
                    "tnum h-9 rounded-[3px] px-3.5 text-[13px] font-medium transition-colors",
                    program.duration_weeks === w
                      ? "bg-text text-bg"
                      : "bg-surface-2 text-muted hover:text-text",
                  )}
                >
                  {w} wks
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <label className="grid grid-cols-1 gap-1.5">
              <span className="text-xs font-medium text-muted">Start date</span>
              <Input
                type="date"
                defaultValue={program.start_date ?? ""}
                onBlur={(e) =>
                  e.target.value &&
                  e.target.value !== program.start_date &&
                  start(async () => {
                    await updateProgram({
                      id: program.id,
                      startDate: e.target.value,
                    });
                  })
                }
                className="w-44"
              />
            </label>
            <Button
              variant={program.is_active ? "outline" : "secondary"}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await setActiveProgram({
                    id: program.id,
                    active: !program.is_active,
                  });
                })
              }
            >
              <Power className="size-4" />
              {program.is_active ? "Deactivate" : "Set as active"}
            </Button>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await resetProgram({ id: program.id });
                })
              }
            >
              <RotateCcw className="size-4" />
              Restart at week 1
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Weekly schedule */}
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Weekly schedule</CardTitle>
        </CardHeader>
        <div className="border-t border-border">
          <ul ref={dayList} className="divide-y divide-border">
            {days.map((d, i) => {
              const tmpl = d.workout_template;
              return (
                <li
                  key={d.id}
                  data-glide={d.id}
                  className="flex items-center gap-3 bg-surface px-4 py-3"
                >
                  {/* The day itself opens its preview, as a row does on iOS,
                      leaving room for the name on a narrow phone. */}
                  <button
                    type="button"
                    onClick={() => setPreviewDayId(d.id)}
                    title="Preview this day"
                    className="-my-1.5 flex min-w-0 flex-1 items-center gap-3 rounded-lg py-1.5 text-left"
                  >
                    <span className="tnum flex size-7 shrink-0 items-center justify-center rounded-[3px] bg-text/[0.06] text-[12px] text-muted">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-text">
                        {tmpl?.day_label || tmpl?.name || "Deleted template"}
                      </span>
                      <span className="tnum flex items-center gap-1 text-xs text-muted">
                        {tmpl ? `${tmpl.template_exercise.length} exercises` : "-"}
                        <Eye className="size-3 shrink-0" aria-hidden />
                      </span>
                    </span>
                  </button>
                  <div className="hidden shrink-0 flex-col sm:flex">
                    <button
                      disabled={i === 0}
                      aria-label="Move up"
                      onClick={() =>
                        start(async () => {
                          applyDays({ kind: "move", id: d.id, direction: "up" });
                          await moveProgramDay({
                            id: d.id,
                            programId: program.id,
                            direction: "up",
                          });
                        })
                      }
                      className="flex h-[22px] w-8 items-center justify-center text-muted hover:text-text disabled:opacity-30"
                    >
                      <ChevronUp className="size-4" />
                    </button>
                    <button
                      disabled={i === days.length - 1}
                      aria-label="Move down"
                      onClick={() =>
                        start(async () => {
                          applyDays({ kind: "move", id: d.id, direction: "down" });
                          await moveProgramDay({
                            id: d.id,
                            programId: program.id,
                            direction: "down",
                          });
                        })
                      }
                      className="flex h-[22px] w-8 items-center justify-center text-muted hover:text-text disabled:opacity-30"
                    >
                      <ChevronDown className="size-4" />
                    </button>
                  </div>
                  {tmpl && (
                    <StartWorkoutButton
                      programDayId={d.id}
                      label="Start"
                      variant="secondary"
                      size="sm"
                      // On a 320pt phone the day's name needs the room more.
                      className="shrink-0 max-[359px]:w-8 max-[359px]:px-0"
                      labelClassName="max-[359px]:sr-only"
                    />
                  )}
                  <button
                    aria-label="Remove day"
                    onClick={() =>
                      start(async () => {
                        applyDays({ kind: "remove", id: d.id });
                        await removeProgramDay({
                          id: d.id,
                          programId: program.id,
                        });
                      })
                    }
                    className="hb-hit -mr-2 flex size-9 shrink-0 items-center justify-center text-muted transition-colors hover:text-danger"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              );
            })}
            {days.length === 0 && (
              <li className="px-4 py-4 text-sm text-muted">No days yet.</li>
            )}
          </ul>
          <div className="p-3">
            <Button variant="outline" size="sm" onClick={() => setPicker(true)}>
              <Plus className="size-4" />
              Add training day
            </Button>
          </div>
        </div>
      </Card>

      {/* Danger zone */}
      <div className="mt-6 flex justify-end">
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted">Delete this program?</span>
            <Button
              variant="danger"
              size="sm"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await deleteProgram({ id: program.id });
                })
              }
            >
              {pending ? <Loader2 className="size-4 animate-spin" /> : "Delete"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmDelete(false)}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            variant="danger"
            size="sm"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="size-4" />
            Delete program
          </Button>
        )}
      </div>

      {/* Add-day picker */}
      <Sheet open={picker} onClose={() => setPicker(false)} title="Add a day">
        <ul className="divide-y divide-border">
          {templates.map((t) => (
            <li key={t.id}>
              <button
                onClick={() => {
                  start(async () => {
                    await addProgramDay({
                      programId: program.id,
                      templateId: t.id,
                    });
                  });
                  setPicker(false);
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2 active:bg-surface-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm text-text">{t.name}</div>
                  <div className="text-xs text-muted">
                    {t.template_exercise.length} exercises
                  </div>
                </div>
                <Plus className="size-4 text-muted" />
              </button>
            </li>
          ))}
          {templates.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-muted">
              No templates yet: create one first.
            </li>
          )}
        </ul>
      </Sheet>

      {/* Preview a day without starting it */}
      {previewDay && (
        <DayPreview
          onClose={() => setPreviewDayId(null)}
          template={previewTemplate}
          programDayId={previewDay.id}
          dayTitle={
            previewTemplate?.day_label ||
            previewTemplate?.name ||
            "Workout"
          }
          exercises={exercises}
        />
      )}
    </div>
  );
}

type ProgramDay = ProgramWithDays["program_day"][number];
type DayEdit = { kind: "move"; id: string; direction: "up" | "down" } | { kind: "remove"; id: string };

/** A program's days after an edit, as the server will have them. */
function editDays(days: ProgramDay[], edit: DayEdit): ProgramDay[] {
  const i = days.findIndex((d) => d.id === edit.id);
  if (i < 0) return days;
  if (edit.kind === "remove") return days.filter((d) => d.id !== edit.id);
  const j = edit.direction === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= days.length) return days;
  const next = [...days];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
