import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A page's title as a readout: the name in upper case, standing on a rule
 * that starts with a bright run and a tick scale in the signal (the
 * instrument), with the subtitle under it. As a page arrives, the page change's
 * name lands where this stands (ShardLayer). The expanded cut is kept for what deserves it (a
 * level's name, a record, the figures), so a page title never competes
 * with them. `stat` sits beside it as a quiet read-out; `action` is the
 * page's one primary control: beside the title from `sm`, under the
 * subtitle on a phone.
 */
export function PageHeader({
  title,
  subtitle,
  action,
  stat,
  className,
  titleClassName,
}: {
  title: React.ReactNode;
  subtitle?: string;
  action?: React.ReactNode;
  stat?: { value: React.ReactNode; label: string };
  className?: string;
  /** The title's size where its column is narrower than the page (History's reader). */
  titleClassName?: string;
}) {
  return (
    <header
      className={cn(
        "mb-8 grid grid-cols-1 sm:mb-10 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-x-6 lg:mb-12",
        className,
      )}
    >
      {/* A long one-word name (a template called "Upper/Lower/Arms") breaks
          rather than running off a narrow phone. */}
      <h1
        className={cn(
          "min-w-0 max-w-3xl text-[2.125rem] font-bold uppercase leading-[1.02] tracking-[0.005em] text-text [overflow-wrap:anywhere] sm:text-[2.5rem] lg:text-[3.25rem] lg:leading-[0.98]",
          titleClassName,
        )}
      >
        {title}
      </h1>
      <div aria-hidden className="hb-title-rule mt-3 sm:col-span-2 sm:row-start-2 lg:mt-4" />
      {subtitle && (
        <p className="mt-3 max-w-xl text-[15px] leading-6 text-muted sm:col-span-2 sm:row-start-3 lg:mt-4 lg:text-[17px] lg:leading-7">
          {subtitle}
        </p>
      )}
      {(stat || action) && (
        <div className="mt-4 flex shrink-0 items-center gap-4 sm:col-start-2 sm:row-start-1 sm:mt-0">
          {stat && (
            <p className="text-[13px] text-muted">
              <span className="font-display mr-1.5 text-[17px] text-text lg:text-[1.75rem]">
                {stat.value}
              </span>
              {stat.label}
            </p>
          )}
          {action}
        </div>
      )}
    </header>
  );
}

/**
 * A section's heading on the canvas, as a readout: a marker in the signal,
 * the name in upper case, and a rule running on to its action (or the edge).
 */
export function SectionLabel({
  children,
  action,
  className,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-3 flex items-center gap-2.5 px-1", className)}>
      <span aria-hidden className="size-1.5 shrink-0 bg-signal shadow-[0_0_6px_rgb(var(--signal-rgb)/0.7)]" />
      <h2 className="min-w-0 text-[15px] font-semibold uppercase leading-5 tracking-[0.06em] text-text [overflow-wrap:anywhere]">
        {children}
      </h2>
      <span aria-hidden className="hb-section-rule min-w-4 flex-1" />
      {action}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center cy-frame px-6 py-10 text-center">
      {icon && (
        <div className="mb-4 flex size-12 items-center justify-center rounded-[3px] bg-surface-2 text-muted">
          {icon}
        </div>
      )}
      <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-text">{title}</h3>
      {body && <p className="mt-1.5 max-w-sm text-sm leading-6 text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
