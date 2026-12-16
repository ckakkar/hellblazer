"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, Ellipsis, Play, Plus, Radio, X } from "lucide-react";
import { FattyMark } from "@/components/ui/fatty-mark";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { ConfirmIconButton } from "@/components/ui/confirm-icon-button";
import { useElapsed } from "@/components/resume-banner";
import { discardSession } from "@/lib/actions/sessions";
import { NAV_SECTIONS, BOTTOM_NAV, IPAD_BOTTOM_NAV, type NavItem } from "./nav-items";
import { MenuOverlay, type NavIdentity } from "./menu-overlay";
import { useWarmTabs } from "./warm-tabs";
import { titleFor } from "./nav-titles";
import { LinkProbe } from "./uplink";
import { useWaitingHref } from "./route-signal";
import { useLiveSession, useLiveWorkout, type LiveWorkout } from "@/lib/live-workout";
import { useAction } from "@/lib/use-action";
import { useIPadApp } from "@/components/ipad-app";

/** Pushed pages get an iOS back button in the top bar, to their parent. */
function backFor(pathname: string): { href: string; label: string } | null {
  if (/^\/history\/[^/]+$/.test(pathname)) return { href: "/history", label: "History" };
  if (/^\/programs\/[^/]+$/.test(pathname)) return { href: "/programs", label: "Programs" };
  return null;
}

/**
 * Tapping the tab you're on does what it does in any iOS app: on a page
 * pushed inside that tab it goes back to the tab's root (the link's normal
 * navigation), and on the root itself it scrolls to the top.
 */
function scrollToTopIfHere(e: React.MouseEvent, href: string, pathname: string) {
  if (pathname !== href) return;
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function useActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(href + "/");
}

/* The active highlight carries a view-transition name, so on navigation the
   browser morphs the old highlight into the new one: the selection visibly
   travels to where you went, with no JavaScript animating it. */
function ActiveHighlight() {
  return (
    <span
      aria-hidden
      className="absolute inset-0 rounded-[2px] bg-text/[0.05] shadow-[inset_2px_0_0_rgb(var(--accent-rgb)),-6px_0_14px_-8px_rgb(var(--accent-rgb)/0.9)]"
      style={{ viewTransitionName: "hb-side-active" }}
    />
  );
}

/* Desktop links prefetch only the page's shell (Next's default), not the
   whole page the phone's tab bar keeps warm: a click shows the bar loader at
   once and the page streams in behind it. With whole pages prefetched, the
   sidebar swapped pages with no loader at all. */
function SidebarLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] font-medium tracking-[-0.01em] transition-colors pointer-coarse:py-2.5",
        active ? "text-accent-ink" : "text-muted hover:text-text active:text-text",
      )}
    >
      {active && <ActiveHighlight />}
      <item.icon className="relative size-[18px] shrink-0" />
      <span className="relative min-w-0 flex-1 truncate">{item.label}</span>
      <LinkProbe href={item.href} />
    </Link>
  );
}

/**
 * The sidebar's one accent control. With nothing under way it starts a
 * workout; mid-workout it is the workout, with its clock running, so every
 * desktop page shows it without a banner across the top.
 */
function SidebarWorkout() {
  const live = useLiveSession();
  const pathname = usePathname();
  const ipad = useIPadApp();
  if (ipad) return live ? <SidebarWatchLive live={live} here={pathname === `/log/${live.id}`} /> : null;
  if (!live) {
    return (
      <Link
        href="/log"
        aria-current={pathname === "/log" ? "page" : undefined}
        className={cn(buttonVariants({ variant: "accent", size: "lg" }), "w-full")}
      >
        <Plus className="size-[18px]" strokeWidth={2.5} />
        Start workout
        <LinkProbe href="/log" />
      </Link>
    );
  }
  return <SidebarLiveCard live={live} here={pathname === `/log/${live.id}`} />;
}

function SidebarLiveCard({ live, here }: { live: LiveWorkout; here: boolean }) {
  const elapsed = useElapsed(live.startedAt);
  const [pending, start] = useAction("discard the workout");
  const sets = `${live.workingSets} ${live.workingSets === 1 ? "set" : "sets"}`;
  return (
    <div className="cy-frame p-3" aria-current={here ? "page" : undefined}>
      <div className="flex items-start gap-2.5 pl-0.5">
        <span className="mt-[7px] size-2 shrink-0 rounded-[3px] bg-accent" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium text-text">{live.title ?? "Workout"}</p>
          <p className="tnum truncate text-[13px] text-muted">
            {elapsed ? (
              <span className="text-accent-ink" suppressHydrationWarning>
                {elapsed}
              </span>
            ) : "In progress"}, {sets}
          </p>
        </div>
        {/* Discarding the workout you're looking at would pull the page out
            from under you; the logger has its own way out. */}
        {!here && (
          <ConfirmIconButton
            icon={X}
            label="Discard workout"
            confirmLabel="Tap again to discard the workout"
            disabled={pending}
            onConfirm={() => start(async () => void (await discardSession({ id: live.id })))}
            className="-mr-1 -mt-1 rounded-[3px]"
          />
        )}
      </div>
      {!here && (
        <Link
          href={`/log/${live.id}`}
          prefetch
          transitionTypes={["nav-forward"]}
          className={cn(buttonVariants({ variant: "accent" }), "mt-3 w-full")}
        >
          <Play className="size-4" />
          Resume
          <LinkProbe href={`/log/${live.id}`} />
        </Link>
      )}
    </div>
  );
}

/**
 * The iPad's version: the workout running on the phone or the watch, to
 * watch as it happens. Nothing to discard or finish here; that's done where
 * it's being lifted.
 */
function SidebarWatchLive({ live, here }: { live: LiveWorkout; here: boolean }) {
  const elapsed = useElapsed(live.startedAt);
  const sets = `${live.workingSets} ${live.workingSets === 1 ? "set" : "sets"}`;
  return (
    <div className="cy-frame p-3" aria-current={here ? "page" : undefined}>
      <div className="flex items-start gap-2.5 pl-0.5">
        <span className="mt-[7px] size-2 shrink-0 rounded-[3px] bg-accent" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium text-text">{live.title ?? "Workout"}</p>
          <p className="tnum truncate text-[13px] text-muted">
            {elapsed ? (
              <span className="text-accent-ink" suppressHydrationWarning>
                {elapsed}
              </span>
            ) : "Live"}, {sets}
          </p>
        </div>
      </div>
      {!here && (
        <Link
          href={`/log/${live.id}`}
          prefetch
          transitionTypes={["nav-forward"]}
          className={cn(buttonVariants({ variant: "accent" }), "mt-3 w-full")}
        >
          <Radio className="size-4" />
          Watch live
          <LinkProbe href={`/log/${live.id}`} />
        </Link>
      )}
    </div>
  );
}

/** The lifter at the foot of the sidebar: their initial and name. */
function SidebarYou({ identity, active }: { identity: NavIdentity; active: boolean }) {
  return (
    <Link
      href="/settings"
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-3 rounded-xl p-2 transition-colors",
        !active && "hover:bg-text/[0.04]",
      )}
    >
      {active && <ActiveHighlight />}
      <span className="font-display relative flex size-10 shrink-0 items-center justify-center rounded-[0.625rem] bg-surface-2 text-[17px] text-muted">
        {identity.name.charAt(0).toUpperCase()}
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium text-text">{identity.name}</span>
        <span className="block truncate text-[12px] text-muted">Profile and settings</span>
      </span>
      <LinkProbe href="/settings" />
    </Link>
  );
}

export function AppNav({
  userEmail,
  identity,
}: {
  userEmail?: string;
  identity: NavIdentity;
}) {
  const isActive = useActive();
  const pathname = usePathname();
  const ipad = useIPadApp();
  const tabs = ipad ? IPAD_BOTTOM_NAV : BOTTOM_NAV;
  // A tab whose page is still on its way lights in the signal at once.
  const waiting = useWaitingHref();
  // While a workout is under way, every "start one" control resumes it.
  const live = useLiveWorkout();
  // Mid-workout the Log tab is the logger itself: nothing to warm there.
  useWarmTabs(tabs.filter((item) => !(live && item.href === "/log")).map((item) => item.href));
  const resume = (item: NavItem): NavItem =>
    live && item.href === "/log"
      ? { ...item, href: `/log/${live}`, label: "Resume workout", icon: Play }
      : item;

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        aria-label="Sidebar"
        className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-text/[0.06] bg-bg px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-[calc(env(safe-area-inset-top)+1.5rem)] md:flex"
        style={{ viewTransitionName: "hb-sidebar" }}
        data-vt-chrome=""
      >
        <Link href="/dashboard" className="flex items-center gap-2 self-start px-3">
          <FattyMark className="size-[18px] text-accent" />
          <span className="font-display text-[1.375rem] leading-none text-text">Fatty</span>
        </Link>
        {(!ipad || live) && (
          <div className="mt-7">
            <SidebarWorkout />
          </div>
        )}
        <nav aria-label="Main" className="mt-7 flex flex-col gap-5">
          {NAV_SECTIONS.map((items, i) => (
            <div key={i} className="flex flex-col gap-0.5">
              {items.map((item) => (
                <SidebarLink key={item.href} item={item} active={isActive(item.href)} />
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto border-t border-text/[0.06] pt-3">
          <SidebarYou identity={identity} active={isActive("/settings")} />
        </div>
      </aside>

      <MobileTopBar identity={identity} email={userEmail} />

      {/* Mobile dock: a cut bar with a signal edge, a phone's width at most
          (an iPad's narrow Split View window gets a phone layout). */}
      <nav
        className="cy-frame cy-dock fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] z-30 mx-auto grid h-16 max-w-[27.5rem] grid-cols-5 px-1 min-[400px]:inset-x-4 md:hidden"
        style={{ viewTransitionName: "hb-tabbar" }}
        data-vt-chrome=""
      >
        {tabs.map((item) => {
          const active = isActive(item.href);
          const isLog = item.href === "/log";
          if (isLog) {
            const target = resume(item);
            return (
              <Link
                key={item.href}
                href={target.href}
                prefetch={false}
                aria-label={target.label}
                className="flex items-center justify-center"
              >
                <span className="cy-cut flex size-11 items-center justify-center bg-accent text-on-accent [--cut:9px]">
                  {live ? (
                    <Play className="size-5 fill-current" strokeWidth={2.5} />
                  ) : (
                    <Plus className="size-5" strokeWidth={2.5} />
                  )}
                </span>
                <LinkProbe href={target.href} />
              </Link>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              onClick={(e) => scrollToTopIfHere(e, item.href, pathname)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 pb-1 transition-colors",
                active ? "text-accent-ink" : waiting === item.href ? "text-signal" : "text-muted active:text-text",
              )}
            >
              {/* The active tab's underline, in the accent's light. It
                  carries a view-transition name, so it travels to the tab
                  you went to. */}
              {active && (
                <span
                  aria-hidden
                  className="absolute bottom-1.5 left-1/2 h-0.5 w-5 -translate-x-1/2 bg-accent shadow-[0_0_8px_rgb(var(--accent-rgb)/0.9)]"
                  style={{ viewTransitionName: "hb-tab-active" }}
                />
              )}
              <item.icon className="relative size-[20px]" strokeWidth={active ? 2 : 1.6} />
              <span className="cy-label relative text-[9px] leading-3 tracking-[0.04em] min-[400px]:text-[9.5px] min-[400px]:tracking-[0.1em]">{item.label}</span>
              <LinkProbe href={item.href} />
            </Link>
          );
        })}
      </nav>
    </>
  );
}

/* Mobile top bar. Clear at rest, frosting once content scrolls under it; the
   page's own title fades in at the same moment, iOS-style, so you always know
   where you are without a second heading on screen. Secondary destinations
   live behind ••• in a full-page menu instead of four bare icons. */
function MobileTopBar({ identity, email }: { identity: NavIdentity; email?: string }) {
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const title = titleFor(pathname);
  const back = backFor(pathname);

  return (
    <>
      <header
        className="hb-topbar fixed inset-x-0 top-0 z-30 pt-[env(safe-area-inset-top)] md:hidden"
        style={{ viewTransitionName: "hb-topbar" }}
        data-vt-chrome=""
      >
        <div className="relative flex h-11 items-center justify-between px-2 min-[400px]:px-3">
          {back ? (
            <Link
              href={back.href}
              transitionTypes={["nav-back"]}
              className="flex h-11 items-center pr-3 text-[17px] text-text active:opacity-60"
            >
              <ChevronLeft className="size-7 -mr-0.5" strokeWidth={2.25} />
              {back.label}
            </Link>
          ) : (
            <Link
              href="/dashboard"
              aria-label="Home"
              className="flex size-11 items-center justify-center rounded-[3px]"
            >
              <FattyMark className="size-[18px] text-accent" />
            </Link>
          )}
          <span
            aria-hidden
            className="hb-topbar-title pointer-events-none absolute inset-x-16 truncate text-center text-[16px] font-semibold tracking-[-0.015em] text-text"
          >
            {title}
          </span>
          <button
            type="button"
            onClick={() => setMore(true)}
            aria-label="Menu"
            aria-haspopup="dialog"
            aria-expanded={more}
            className="flex size-11 items-center justify-center rounded-[3px] text-text"
          >
            <Ellipsis className="size-[22px]" />
          </button>
        </div>
      </header>

      <MenuOverlay
        open={more}
        onClose={() => setMore(false)}
        identity={identity}
        email={email}
      />
    </>
  );
}
