"use client";

import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, LogOut, Play, Plus, Radio, X } from "lucide-react";
import { FattyMark } from "@/components/ui/fatty-mark";
import { Portal } from "@/components/ui/portal";
import { useModal, usePresence } from "@/components/ui/use-modal";
import { signOutOfApp } from "@/lib/sign-out";
import { cn } from "@/lib/utils";
import { useLiveWorkout } from "@/lib/live-workout";
import { useIPadApp } from "@/components/ipad-app";
import { BOTTOM_NAV, IPAD_BOTTOM_NAV, SECONDARY_NAV } from "./nav-items";
import { markWaitingFrom } from "./route-signal";

/** Matches the `.hb-menu` exit transition in globals.css. */
const EXIT_MS = 240;

export type NavIdentity = {
  name: string;
};

/** One line under each destination, so a tile says what's behind it. */
const HINTS: Record<string, string> = {
  "/history": "Sessions",
  "/templates": "Split days",
  "/exercises": "Library",
};

/**
 * The phone's full-page menu, behind the top bar's ••• (which becomes the ✕
 * in the same spot). The page frosts over and the menu rises in: who you
 * are first, then the destinations the tab bar has no room for as big
 * thumb-sized tiles. One tap goes anywhere; the tab bar keeps the everyday
 * five.
 */
export function MenuOverlay({
  open,
  onClose,
  identity,
  email,
}: {
  open: boolean;
  onClose: () => void;
  identity: NavIdentity;
  email?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const mounted = usePresence(open, EXIT_MS);
  useModal(open, panelRef, onClose);
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const live = useLiveWorkout();
  const ipad = useIPadApp();

  if (!mounted) return null;
  // The menu covers the tab bar, so it carries the main tabs too (Log is the
  // big button below, Profile is the card at the top). The iPad's tabs have
  // History in place of Log, and no button: workouts start on the phone.
  const main = (ipad ? IPAD_BOTTOM_NAV : BOTTOM_NAV).filter(
    (i) => i.href !== "/log" && i.href !== "/settings",
  );
  const tiles = SECONDARY_NAV.filter((i) => !main.some((m) => m.href === i.href));
  // Items rise in one after another, top to bottom.
  const rise = (i: number) => ({ animationDelay: `${60 + i * 45}ms` });

  return (
    <Portal>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        tabIndex={-1}
        data-state={open ? "open" : "closed"}
        className={cn(
          "hb-menu fixed inset-0 z-40 flex flex-col overflow-y-auto overscroll-contain focus:outline-none md:hidden",
          !open && "pointer-events-none",
        )}
      >
        <div aria-hidden className="hb-menu-scrim fixed inset-0 -z-10" />

        {/* Same row as the top bar, so the ✕ lands where the ••• was */}
        <div className="box-content flex h-11 shrink-0 items-center justify-between px-2 pt-[env(safe-area-inset-top)] min-[400px]:px-3">
          <Link
            href="/dashboard"
            onClick={onClose}
            aria-label="Home"
            className="flex size-11 items-center justify-center rounded-[3px]"
          >
            <FattyMark className="size-[18px] text-accent" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="hb-menu-close cy-cut flex size-11 items-center justify-center bg-text/[0.08] text-text [--cut:7px] active:bg-text/[0.14]"
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-3 px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-5 min-[400px]:px-5">
          {/* You */}
          <Link
            href="/settings"
            onClick={(e) => {
              markWaitingFrom(e, "/settings");
              onClose();
            }}
            className="hb-hero-rise cy-frame flex items-center gap-3.5 p-3 pr-4 [--cut:12px] active:[--frame-fill:var(--color-surface-2)]"
            style={rise(0)}
          >
            <span className="font-display cy-cut flex size-14 shrink-0 items-center justify-center bg-surface-2 text-[1.375rem] text-signal [--cut:8px]">
              {identity.name.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px] font-semibold tracking-[-0.015em] text-text">
                {identity.name}
              </span>
              <span className="block truncate text-[13px] text-muted">Profile and settings</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted" />
          </Link>

          {/* Everything below sits at the foot of the screen, in thumb reach. */}
          <ul className="mt-auto pt-4 [@media(max-height:760px)]:hidden">
            {main.map((item, i) => {
              const active = isActive(item.href);
              return (
                <li key={item.href} className="hb-hero-rise" style={rise(1 + i)}>
                  <Link
                    href={item.href}
                    onClick={(e) => {
                      markWaitingFrom(e, item.href);
                      onClose();
                    }}
                    aria-current={active ? "page" : undefined}
                    className="group flex items-center justify-between py-1.5"
                  >
                    <span
                      className={cn(
                        "text-[2.125rem] font-bold uppercase leading-[1.08] tracking-[0.01em] transition-colors",
                        active ? "text-text" : "text-text/55 group-active:text-text",
                      )}
                    >
                      {item.label}
                    </span>
                    {active && <span className="h-0.5 w-6 bg-accent shadow-[0_0_8px_rgb(var(--accent-rgb)/0.9)]" aria-hidden />}
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* On a tall screen the list above takes the space; without it, the tiles drop to thumb reach. */}
          <div
            className={cn(
              "mt-auto grid gap-3 [@media(min-height:761px)]:mt-2",
              tiles.length === 2 ? "grid-cols-2" : "grid-cols-3",
            )}
          >
            {tiles.map((item, i) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={(e) => {
                    markWaitingFrom(e, item.href);
                    onClose();
                  }}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "hb-hero-rise cy-frame flex h-[7.5rem] flex-col justify-between p-3.5 [--cut:12px]",
                    active
                      ? "[--frame-fill:var(--color-surface-2)] [--frame:rgb(var(--signal-rgb)/0.5)]"
                      : "active:[--frame-fill:var(--color-surface-2)]",
                  )}
                  style={rise(5 + i)}
                >
                  <span className="flex size-10 items-center justify-center rounded-[2px] bg-signal/[0.08]">
                    <item.icon className="size-5 text-signal" />
                  </span>
                  <span>
                    <span className="block text-[15px] font-semibold tracking-[-0.01em] text-text">{item.label}</span>
                    <span className="block truncate text-[12px] text-muted">{HINTS[item.href]}</span>
                  </span>
                </Link>
              );
            })}
          </div>

          {(!ipad || live) && (
            <Link
              href={live ? `/log/${live}` : "/log"}
              onClick={(e) => {
                markWaitingFrom(e, live ? `/log/${live}` : "/log");
                onClose();
              }}
              className="hb-hero-rise cy-cut mt-1 flex h-14 items-center justify-center gap-2 bg-accent text-[15px] font-semibold uppercase tracking-[0.06em] text-on-accent [--cut:12px] active:opacity-85"
              style={rise(8)}
            >
              {ipad ? (
                <Radio className="size-5" strokeWidth={2.5} />
              ) : live ? (
                <Play className="size-5 fill-current" strokeWidth={2.5} />
              ) : (
                <Plus className="size-5" strokeWidth={2.5} />
              )}
              {ipad ? "Watch live" : live ? "Resume workout" : "Start a workout"}
            </Link>
          )}

          <div
            className="hb-hero-rise flex items-center justify-between gap-3 pt-3"
            style={rise(9)}
          >
            <span className="min-w-0 truncate text-[13px] text-muted">{email}</span>
            <form action={signOutOfApp}>
              <button
                type="submit"
                className="flex shrink-0 items-center gap-1.5 rounded-[3px] px-3 py-2 text-[14px] font-medium text-muted transition-colors hover:text-danger"
              >
                <LogOut className="size-4" />
                Sign out
              </button>
            </form>
          </div>
        </nav>
      </div>
    </Portal>
  );
}
