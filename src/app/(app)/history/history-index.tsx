"use client";

import { createContext, use, useLayoutEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { format, parseISO } from "date-fns";
import { PageHeader } from "@/components/ui/page-header";
import type { DeletedWorkout, SessionSummary } from "@/lib/data/sessions";
import { formatVolume, type Unit } from "@/lib/units";
import { cn } from "@/lib/utils";
import { HistoryList, indexScroll } from "./history-list";
import { RecentlyDeleted } from "./recently-deleted";

/** The record's order, for the reader: an entry's number and its neighbours. */
type Entries = {
  /** Session ids, newest first (History's order). */
  ids: string[];
  /** Each session's number: the first ever is 1. */
  numbers: Map<string, number>;
  sessions: SessionSummary[];
  unit: Unit;
};

const EntriesContext = createContext<Entries | null>(null);

type Neighbour = { href: string; title: string } | null;

/** Where an entry stands in the record: "141 of 142", and the ones either side. */
export function useEntry(id: string): { n: number; total: number; newer: Neighbour; older: Neighbour } | null {
  const entries = use(EntriesContext);
  if (!entries) return null;
  const i = entries.ids.indexOf(id);
  if (i < 0) return null;
  const at = (j: number): Neighbour => {
    const s = entries.sessions.find((x) => x.session_id === entries.ids[j]);
    if (!s?.session_id) return null;
    // One still under way opens in the logger.
    return { href: s.finished_at ? `/history/${s.session_id}` : `/log/${s.session_id}`, title: s.title ?? "Session" };
  };
  return { n: entries.numbers.get(id) ?? 0, total: entries.ids.length, newer: at(i - 1), older: at(i + 1) };
}

/** The entry open in the reader, from the path (/history/<id>). */
function openEntry(pathname: string): string | null {
  const m = /^\/history\/([^/]+)$/.exec(pathname);
  return m ? m[1] : null;
}

const wide = () => window.matchMedia("(min-width: 1024px)").matches;

export function HistoryIndex({
  sessions,
  templates,
  lifts,
  sessionLifts,
  deleted,
  unit,
  children,
}: {
  sessions: SessionSummary[];
  templates: { id: string; name: string }[];
  lifts: { id: string; name: string }[];
  sessionLifts: Record<string, number[]>;
  deleted: DeletedWorkout[];
  unit: Unit;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const open = openEntry(pathname);

  const entries = useMemo<Entries>(() => {
    const ids = sessions.flatMap((s) => (s.session_id ? [s.session_id] : []));
    return { ids, numbers: new Map(ids.map((id, i) => [id, ids.length - i])), sessions, unit };
  }, [sessions, unit]);

  // On a phone the reader takes the screen and the index waits under it:
  // opening an entry starts the reader at its top, and Back puts the index
  // back where it was (the page change covers both, so neither jump shows).
  const was = useRef(open);
  const indexRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = open;
    if (wide()) {
      // Beside the reader, the open entry's row stays in view in the index.
      const list = indexRef.current;
      const row = open ? list?.querySelector<HTMLElement>('[aria-current="page"]') : null;
      if (list && row) {
        // What of the index is on screen: it can start below the top (a
        // banner over it) and run past the bottom until the page scrolls.
        const l = list.getBoundingClientRect();
        const r = row.getBoundingClientRect();
        const top = Math.max(l.top, 0);
        const bottom = Math.min(l.bottom, window.innerHeight);
        if (r.top < top || r.bottom > bottom) list.scrollTop += r.top - (top + (bottom - top) / 3);
      }
      return;
    }
    if (before === open) return;
    if (open) {
      window.scrollTo(0, 0);
    } else if (before && indexScroll.y != null) {
      const y = indexScroll.y;
      window.scrollTo(0, y);
      // Again once the router has done its own scrolling for the change.
      requestAnimationFrame(() => window.scrollTo(0, y));
    }
  }, [open]);

  return (
    <EntriesContext value={entries}>
      {/* From lg the index holds the left column at the window's height,
          scrolling on its own, and the reader takes the rest. */}
      <div className="lg:grid lg:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)] lg:items-start lg:gap-10 xl:gap-14">
        <div
          ref={indexRef}
          data-history-index=""
          className={cn(
            "lg:sticky lg:top-0 lg:-mt-2 lg:h-dvh lg:overflow-y-auto lg:overscroll-contain lg:pb-10 lg:pr-3 lg:pt-2",
            open && "max-lg:hidden",
          )}
        >
          <PageHeader
            title="History"
            stat={{ value: sessions.length, label: sessions.length === 1 ? "entry" : "entries" }}
          />
          <HistoryList
            sessions={sessions}
            numbers={entries.numbers}
            templates={templates}
            lifts={lifts}
            sessionLifts={sessionLifts}
            open={open}
            unit={unit}
          />
          <RecentlyDeleted workouts={deleted} />
        </div>
        <div data-reader="" className={cn("min-w-0", !open && "max-lg:hidden")}>
          {children}
        </div>
      </div>
    </EntriesContext>
  );
}

/**
 * The reader with no entry open (a desktop's /history): the record as a
 * whole, and the latest entry to open. On a phone the index is the page.
 */
export function RecordOverview() {
  const entries = use(EntriesContext);
  if (!entries || entries.sessions.length === 0) return null;
  const { sessions, unit } = entries;
  const latest = sessions.find((s) => s.finished_at && s.session_id) ?? null;
  const dated = sessions.filter((s) => s.session_date);
  const first = dated[dated.length - 1]?.session_date ?? null;
  const month = latest?.session_date?.slice(0, 7) ?? null;
  const inMonth = month ? sessions.filter((s) => s.session_date?.startsWith(month)) : [];
  const sets = sessions.reduce((n, s) => n + Number(s.working_sets ?? 0), 0);
  const volume = sessions.reduce((n, s) => n + Number(s.total_volume ?? 0), 0);
  const stats = [
    { label: "Entries", value: String(sessions.length) },
    { label: "Working sets", value: sets.toLocaleString("en-GB") },
    { label: "Lifted", value: formatVolume(volume, unit) },
  ];
  return (
    <section className="pt-2">
      <p className="cy-label text-muted">The record{first ? ` · since ${format(parseISO(first), "MMMM yyyy")}` : ""}</p>
      <div className="mt-4 grid grid-cols-3 divide-x divide-text/[0.08] border-y border-signal/25 py-5">
        {stats.map((st) => (
          <div key={st.label} className="min-w-0 px-6 first:pl-1">
            <p className="cy-label truncate text-muted">{st.label}</p>
            <p className="font-display mt-2 truncate text-[2.25rem] leading-none text-text">{st.value}</p>
          </div>
        ))}
      </div>
      {month && (
        <p className="tnum mt-4 text-[15px] text-muted">
          {format(parseISO(`${month}-01`), "MMMM")}: {inMonth.length} {inMonth.length === 1 ? "entry" : "entries"},{" "}
          {inMonth.reduce((n, s) => n + Number(s.working_sets ?? 0), 0)} working sets.
        </p>
      )}
      {latest && (
        <Link
          href={`/history/${latest.session_id}`}
          data-shard-title={latest.title ?? undefined}
          className="mt-8 flex items-center gap-4 cy-frame px-5 py-4 transition-colors hover:[--frame-fill:var(--color-surface-2)] active:[--frame-fill:var(--color-surface-3)]"
        >
          <span className="min-w-0 flex-1">
            <span className="cy-label block text-muted">Latest entry</span>
            <span className="mt-1 block truncate text-[17px] font-medium text-text">{latest.title ?? "Session"}</span>
          </span>
          <span className="tnum shrink-0 text-[13px] text-muted">
            {latest.session_date ? format(parseISO(latest.session_date), "EEE d MMM") : ""}
          </span>
        </Link>
      )}
      <p className="mt-6 text-[15px] text-muted">Pick an entry from the index to read it here.</p>
    </section>
  );
}
