"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { StartWorkoutLink } from "@/components/start-workout-link";
import { format, parseISO } from "date-fns";
import { CalendarDays } from "lucide-react";
import { SearchField } from "@/components/ui/search-field";
import { SwipeRow } from "@/components/ui/swipe-row";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/page-header";
import { formatVolume, type Unit } from "@/lib/units";
import { cn } from "@/lib/utils";
import type { SessionSummary } from "@/lib/data/sessions";
import { discardSession } from "@/lib/actions/sessions";

/** How long Undo stays up before a swiped-away workout is really deleted. */
const UNDO_MS = 5000;

type TemplateOption = { id: string; name: string };

/** Where the index was scrolled when an entry was opened on a phone, so Back
 *  returns to the same row (HistoryIndex). */
export const indexScroll: { y: number | null } = { y: null };

const UUID = /^[0-9a-f-]{36}$/i;

export function HistoryList({
  sessions,
  numbers,
  templates,
  lifts,
  sessionLifts,
  open,
  unit,
}: {
  sessions: SessionSummary[];
  /** Each session's number in the record. */
  numbers: Map<string, number>;
  templates: TemplateOption[];
  /** Every lift trained, for "with this lift". */
  lifts: { id: string; name: string }[];
  /** Each lift's sessions, as places in `sessions`. */
  sessionLifts: Record<string, number[]>;
  /** The entry open in the reader: its row stays lit. */
  open: string | null;
  unit: Unit;
}) {
  const router = useRouter();
  const [templateId, setTemplateId] = useState("all");
  // The lift filter starts from the link that opened History (Progress's
  // "every session with this lift", ?exercise=) and is the page's own after.
  const fromLink = useSearchParams().get("exercise");
  const [liftId, setLiftId] = useState(fromLink && UUID.test(fromLink) ? fromLink : null);
  const liftSessions = useMemo(
    () => (liftId ? new Set((sessionLifts[liftId] ?? []).map((i) => sessions[i]?.session_id)) : null),
    [liftId, sessionLifts, sessions],
  );
  const [q, setQ] = useState("");
  // The address keeps the filter (a reload, a share), with no trip to the
  // server: the page filters itself. Put back whenever the address loses
  // it while it's on screen: returning from an entry, or History tapped
  // again, by whichever link.
  useEffect(() => {
    if (open) return;
    const url = new URL(window.location.href);
    if (url.pathname !== "/history" || url.searchParams.get("exercise") === liftId) return;
    if (liftId) url.searchParams.set("exercise", liftId);
    else url.searchParams.delete("exercise");
    // `null`, not the router's own state: with that, Next takes it for its
    // own write and useSearchParams never hears of it.
    window.history.replaceState(null, "", url);
  }, [open, liftId, fromLink]);

  // Swipe to delete, as in Mail: the row goes at once, and it's only deleted
  // for real once Undo has had its few seconds.
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  // Once the record no longer has a deleted workout, the server's word is
  // enough: it stops being hidden here, so restoring it (Recently deleted)
  // brings it back into this index, which stays mounted.
  const [hiddenFor, setHiddenFor] = useState(sessions);
  if (hiddenFor !== sessions) {
    setHiddenFor(sessions);
    const ids = new Set(sessions.map((x) => x.session_id));
    if ([...hidden].some((id) => !ids.has(id))) setHidden(new Set([...hidden].filter((id) => ids.has(id))));
  }
  const [pending, setPending] = useState<{ id: string; title: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef(pending);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  const commit = useCallback((p: { id: string }) => {
    discardSession({ id: p.id }).catch(() => {
      setHidden((prev) => {
        const next = new Set(prev);
        next.delete(p.id);
        return next;
      });
      setFailed(true);
    });
  }, []);

  function remove(s: SessionSummary) {
    if (!s.session_id) return;
    // The entry being read goes with it.
    if (s.session_id === open) router.replace("/history");
    // A second delete settles the first.
    if (timer.current) clearTimeout(timer.current);
    if (pendingRef.current) commit(pendingRef.current);
    const p = { id: s.session_id, title: s.title ?? "Session" };
    setHidden((prev) => new Set(prev).add(p.id));
    setPending(p);
    setFailed(false);
    timer.current = setTimeout(() => {
      timer.current = null;
      commit(p);
      setPending(null);
    }, UNDO_MS);
  }

  function undo() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pendingRef.current;
    if (p) {
      setHidden((prev) => {
        const next = new Set(prev);
        next.delete(p.id);
        return next;
      });
    }
    setPending(null);
  }

  // Leaving the page doesn't cancel a delete that was asked for.
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        if (pendingRef.current) commit(pendingRef.current);
      }
    },
    [commit],
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return sessions.filter((sess) => {
      if (sess.session_id && hidden.has(sess.session_id)) return false;
      if (liftSessions && !liftSessions.has(sess.session_id ?? "")) return false;
      if (templateId === "all") {
        // no-op
      } else if (templateId === "freeform") {
        if (sess.template_id) return false;
      } else if (sess.template_id !== templateId) {
        return false;
      }
      if (!s) return true;
      return (
        (sess.title ?? "").toLowerCase().includes(s) ||
        (sess.session_date ?? "").includes(s)
      );
    });
  }, [sessions, templateId, q, hidden, liftSessions]);

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={<CalendarDays className="size-6" />}
        title="No sessions logged yet"
        body="Every workout you finish lands here, newest first."
        action={
          <StartWorkoutLink />
        }
      />
    );
  }

  // Month sections: a long record reads by month, the way you remember it.
  const months: { key: string; label: string; rows: SessionSummary[] }[] = [];
  for (const s of filtered) {
    const d = s.session_date ? parseISO(s.session_date) : null;
    const key = d ? format(d, "yyyy-MM") : "undated";
    const label = d ? format(d, "MMMM yyyy") : "No date";
    const last = months[months.length - 1];
    if (last?.key === key) last.rows.push(s);
    else months.push({ key, label, rows: [s] });
  }
  const monthSets = (rows: SessionSummary[]) => rows.reduce((n, s) => n + Number(s.working_sets ?? 0), 0);

  return (
    <div>
      {/* Search on its own line, the two filters sharing the next: the
          index is a column's width on a desktop. */}
      <div className="mb-8 space-y-2">
        <SearchField value={q} onValueChange={setQ} placeholder="Search by title or date" />
        <div className={cn("grid gap-2", lifts.length > 0 && "grid-cols-2")}>
          <Select
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            aria-label="Filter by template"
          >
            <option value="all">All templates</option>
            <option value="freeform">Freeform only</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          {lifts.length > 0 && (
            <Select
              value={liftId ?? "all"}
              onChange={(e) => {
                const id = e.target.value === "all" ? null : e.target.value;
                setLiftId(id);
              }}
              aria-label="Filter by lift"
            >
              <option value="all">Any lift</option>
              {lifts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      </div>

      <div className="space-y-8">
        {months.map((m) => (
          <section key={m.key}>
            {/* Each month heads its entries: its name, then how many and the
                working sets they came to. */}
            <h2 className="mb-2 flex items-baseline justify-between gap-3 px-1">
              <span className="cy-label text-text">{m.label}</span>
              <span className="tnum text-[13px] text-muted">
                {m.rows.length} · {monthSets(m.rows)} sets
              </span>
            </h2>
            <div className="divide-y divide-text/[0.08] border-y border-text/[0.12]">
              {m.rows.map((s) => {
                const lit = s.session_id === open;
                const n = s.session_id ? numbers.get(s.session_id) : undefined;
                return (
                  <SwipeRow key={s.session_id} onAction={() => remove(s)}>
                    <Link
                      href={s.finished_at ? `/history/${s.session_id}` : `/log/${s.session_id}`}
                      data-shard-title={s.title ?? undefined}
                      aria-current={lit ? "page" : undefined}
                      onClick={() => {
                        indexScroll.y = window.scrollY;
                      }}
                      className={cn(
                        "flex items-center gap-3 px-1 py-3.5 transition-colors",
                        lit
                          ? "bg-surface-2 shadow-[inset_2px_0_0_rgb(var(--signal-rgb))]"
                          : "bg-bg hover:bg-surface active:bg-surface-2",
                      )}
                    >
                      {/* The entry's number in the record: the first ever is 1. */}
                      <span
                        className={cn(
                          "tnum w-9 shrink-0 self-start pt-[3px] text-right text-[12px]",
                          lit ? "text-signal" : "text-muted",
                        )}
                      >
                        {n != null ? `#${n}` : ""}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[15px] font-medium text-text">{s.title ?? "Session"}</span>
                          {!s.finished_at && <Badge variant="accent">Live</Badge>}
                        </div>
                        <p className="tnum mt-0.5 truncate text-[13px] text-muted">
                          {s.session_date ? format(parseISO(s.session_date), "EEE d") : "No date"}
                          {s.duration_min ? ` · ${s.duration_min} min` : ""}
                          {!s.template_id ? " · freeform" : ""}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        {/* A workout just opened has nothing to total yet: "0 kg, 0 sets"
                            read like a failed load. */}
                        {!s.finished_at && !Number(s.working_sets) ? (
                          <p className="text-[13px] text-muted">No sets yet</p>
                        ) : (
                          <>
                            <p className="tnum text-[15px] text-text">{s.working_sets ?? 0} sets</p>
                            <p className="tnum mt-0.5 text-[13px] text-muted">
                              {formatVolume(Number(s.total_volume ?? 0), unit)}
                            </p>
                          </>
                        )}
                      </div>
                    </Link>
                  </SwipeRow>
                );
              })}
            </div>
          </section>
        ))}
        {filtered.length === 0 && (
          <p className="py-8 text-center text-[15px] text-muted">No sessions match your filters.</p>
        )}
      </div>

      {(pending || failed) && (
        <div
          role="status"
          className="hb-glass fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-40 flex items-center gap-3 rounded-2xl py-2.5 pl-4 pr-2 min-[400px]:inset-x-5 md:inset-x-auto md:bottom-6 md:right-6 md:w-96"
        >
          <span className="min-w-0 flex-1 truncate text-[15px] text-text">
            {failed ? "Couldn't delete that workout, so it's back." : `Deleted “${pending?.title}”`}
          </span>
          {failed ? (
            <button
              type="button"
              onClick={() => setFailed(false)}
              className="rounded-xl px-3 py-1.5 text-[15px] font-semibold text-text"
            >
              OK
            </button>
          ) : (
            <button
              type="button"
              onClick={undo}
              className="rounded-xl px-3 py-1.5 text-[15px] font-semibold text-text"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
