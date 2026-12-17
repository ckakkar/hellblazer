"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarRange,
  ChevronRight,
  Loader2,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { PageHeader, EmptyState, SectionLabel } from "@/components/ui/page-header";
import { LibraryTabs } from "@/components/nav/library-tabs";
import { ProgramProgressCard } from "@/components/program/program-progress-card";
import { PresetCarousel } from "@/components/program/preset-carousel";
import { cn, selectAllOnFocus } from "@/lib/utils";
import { format } from "date-fns";
import type { ProgramProgress, ProgramWithDays } from "@/lib/data/programs";
import type { TemplateWithExercises } from "@/lib/data/templates";
import type { ActiveSession } from "@/lib/data/sessions";
import type { Preset } from "@/lib/presets";
import type { PresetBreakdown } from "@/lib/preset-stats";
import { createProgram, setActiveProgram } from "@/lib/actions/programs";
import { useAction } from "@/lib/use-action";
import { useIPadApp } from "@/components/ipad-app";

const DURATIONS = [4, 6, 8, 12, 16];

export function ProgramsManager({
  programs,
  templates,
  activeProgress,
  activeSession,
  presets,
  presetBreakdowns,
}: {
  programs: ProgramWithDays[];
  templates: TemplateWithExercises[];
  activeProgress: ProgramProgress | null;
  activeSession: ActiveSession | null;
  presets: Preset[];
  presetBreakdowns?: Record<string, PresetBreakdown>;
}) {
  const [pending, start] = useAction("save the change");
  const [creating, setCreating] = useState(false);
  const ipad = useIPadApp();

  return (
    <div>
      <PageHeader
        title="Programs"
        subtitle="Your training days, scheduled week by week."
        action={
          <Button
            onClick={() => setCreating(true)}
            disabled={templates.length === 0}
            title={
              templates.length === 0
                ? "Build a template first: programs are made from templates"
                : undefined
            }
          >
            <Plus className="size-4" />
            New program
          </Button>
        }
      />
      <LibraryTabs className="-mt-2 mb-8" />

      {/* On a desktop the running program and the list of them sit side by
          side, so the card isn't stretched into one long red bar. */}
      <div className={cn(activeProgress && "lg:mb-12 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-8")}>
        {activeProgress && (
          <div className="mb-10 lg:mb-0">
            <ProgramProgressCard
              progress={activeProgress}
              activeSession={activeSession}
              href={`/programs/${activeProgress.program.id}`}
              ipad={ipad}
            />
          </div>
        )}

        {programs.length === 0 ? (
          <div className={cn("mb-10", activeProgress && "lg:mb-0")}>
            <EmptyState
              icon={<CalendarRange className="size-6" />}
              title="No programs yet"
              body="Load a starter program below, or build your own from templates."
            />
          </div>
        ) : (
          <section className={cn("mb-10", activeProgress && "lg:mb-0")}>
            <SectionLabel>Your programs</SectionLabel>
            <div className="divide-y divide-text/[0.06] overflow-hidden cy-frame">
              {programs.map((p) => (
                // The whole row opens the program (a stretched link); Make
                // active sits above it. Deleting is on the program's page.
                <div
                  key={p.id}
                  className="relative flex items-center gap-2 pl-4 pr-3 transition-colors hover:bg-text/[0.03] has-[a:active]:bg-text/[0.05]"
                >
                  <Link
                    href={`/programs/${p.id}`}
                    data-shard-title={p.name}
                    className="min-w-0 flex-1 py-3.5 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-text/40"
                  >
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[15px] font-medium text-text">{p.name}</span>
                      {p.is_active && <Badge>Active</Badge>}
                    </span>
                    <span className="tnum mt-0.5 block truncate text-[13px] text-muted">
                      {p.duration_weeks} weeks, {p.program_day.length} days a week
                      {p.start_date ? `, from ${format(new Date(p.start_date + "T00:00:00"), "d MMM")}` : ""}
                    </span>
                  </Link>
                  {!p.is_active && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="z-10"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          await setActiveProgram({ id: p.id, active: true });
                        })
                      }
                    >
                      Make active
                    </Button>
                  )}
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <PresetCarousel presets={presets} breakdowns={presetBreakdowns} />

      <CreateProgramSheet
        open={creating}
        onClose={() => setCreating(false)}
        templates={templates}
      />
    </div>
  );
}

function CreateProgramSheet({
  open,
  onClose,
  templates,
}: {
  open: boolean;
  onClose: () => void;
  templates: TemplateWithExercises[];
}) {
  const [pending, start] = useAction("create the program");
  const [name, setName] = useState("");
  const [weeks, setWeeks] = useState(8);
  const [startDate, setStartDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [selected, setSelected] = useState<string[]>([]);

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function submit() {
    if (!name.trim() || selected.length === 0) return;
    start(async () => {
      await createProgram({
        name: name.trim(),
        durationWeeks: weeks,
        startDate,
        templateIds: selected,
        setActive: true,
      });
      onClose();
      setName("");
      setSelected([]);
      setWeeks(8);
    });
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New program"
      footer={
        <Button
          onClick={submit}
          disabled={pending || !name.trim() || selected.length === 0}
          className="w-full"
          size="lg"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          Create and start
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-5 p-4">
        <label className="grid grid-cols-1 gap-1.5">
          <span className="text-[13px] font-medium text-muted">Program name</span>
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Winter Strength Block"
          />
        </label>

        <div className="grid grid-cols-1 gap-1.5">
          <span className="text-[13px] font-medium text-muted">Run it for</span>
          <div className="flex flex-wrap items-center gap-2">
            {DURATIONS.map((w) => (
              <button
                key={w}
                onClick={() => setWeeks(w)}
                className={cn(
                  "tnum h-9 rounded-[3px] px-3.5 text-[13px] font-medium transition-colors",
                  weeks === w ? "bg-text text-bg" : "bg-surface-2 text-muted hover:text-text",
                )}
              >
                {w} wks
              </button>
            ))}
            <Input
              type="number"
              onFocus={selectAllOnFocus}
              min={1}
              max={52}
              value={weeks}
              onChange={(e) =>
                setWeeks(Math.max(1, Math.min(52, Number(e.target.value) || 1)))
              }
              className="w-20"
              aria-label="Custom weeks"
            />
          </div>
        </div>

        <label className="grid grid-cols-1 gap-1.5">
          <span className="text-[13px] font-medium text-muted">Start date</span>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="sm:w-48"
          />
        </label>

        <div className="grid grid-cols-1 gap-2">
          <span className="text-[13px] font-medium text-muted">
            Weekly schedule{" "}
            <span className="font-normal text-muted">
              Tap templates in order ({selected.length} selected)
            </span>
          </span>
          <div className="grid grid-cols-1 gap-2">
            {templates.map((t) => {
              const order = selected.indexOf(t.id);
              const active = order >= 0;
              return (
                <button
                  key={t.id}
                  onClick={() => toggle(t.id)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors",
                    active ? "bg-text/[0.08]" : "bg-surface-2/60 hover:bg-surface-2 active:bg-surface-2",
                  )}
                >
                  <span
                    className={cn(
                      "tnum flex size-6 shrink-0 items-center justify-center rounded-[3px] text-[12px] font-semibold",
                      active ? "bg-text text-bg" : "shadow-[inset_0_0_0_1.5px_var(--color-border)]",
                    )}
                  >
                    {active ? order + 1 : ""}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-text">
                      {t.name}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {t.template_exercise.length} exercises
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
