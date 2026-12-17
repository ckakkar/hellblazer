"use client";

import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEntry } from "../history-index";

/**
 * The entry's place in the record ("Entry 141 of 142") and a step to the
 * next one either way, so the reader can be read through without going
 * back to the index.
 */
export function EntryNav({ id, className }: { id: string; className?: string }) {
  const entry = useEntry(id);
  if (!entry) return null;
  const step = (to: { href: string; title: string } | null, label: string, Icon: typeof ChevronUp) =>
    to ? (
      <Link
        href={to.href}
        data-shard-title={to.title}
        aria-label={`${label}: ${to.title}`}
        className="hb-hit flex size-9 items-center justify-center rounded-[2px] text-muted shadow-[inset_0_0_0_1px_var(--color-border)] transition-colors hover:text-text active:bg-text/[0.08]"
      >
        <Icon className="size-[18px]" />
      </Link>
    ) : (
      <span aria-hidden className="flex size-9 items-center justify-center text-text/20">
        <Icon className="size-[18px]" />
      </span>
    );
  return (
    <div className={cn("flex items-center gap-4", className)}>
      <p className="cy-label tnum text-signal">
        Entry {entry.n} of {entry.total}
      </p>
      <div className="flex gap-2">
        {step(entry.newer, "Newer entry", ChevronUp)}
        {step(entry.older, "Older entry", ChevronDown)}
      </div>
    </div>
  );
}
