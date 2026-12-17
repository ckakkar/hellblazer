import { redirect } from "next/navigation";
import { requireSessionUser } from "@/lib/auth";
import { AppNav } from "@/components/nav/app-nav";
import { PageTransition } from "@/components/nav/page-transition";
import { ShardLayer } from "@/components/nav/shard-layer";
import { RealtimeSync } from "@/components/realtime-sync";
import { OfflineOutbox } from "@/components/offline-outbox";
import { ResumeBanner } from "@/components/resume-banner";
import { getActiveSession } from "@/lib/data/sessions";
import { getShellProfile } from "@/lib/data/profile";
import { NativeBridge } from "@/components/native/native-bridge";
import { PullToRefresh } from "@/components/native/pull-to-refresh";
import { WorkoutActivitySync } from "@/components/native/workout-activity-sync";
import { LiveWorkoutProvider } from "@/components/live-workout-provider";
import { DeviceSync } from "@/components/native/device-sync";
import { getAccent, getUnit } from "@/lib/settings";
import { accentSwatch } from "@/lib/accents";
import { isIPadApp } from "@/lib/surface";
import { IPadAppProvider } from "@/components/ipad-app";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The workout under way is read with the rest, not streamed in after: the
  // banner arriving a beat after the page pushed everything under it down
  // ~90pt on every cold open. One small query, alongside the others. Failing
  // it only loses the banner.
  const [user, shell, unit, accent, ipad, activeSession] = await Promise.all([
    requireSessionUser(),
    getShellProfile(),
    getUnit(),
    getAccent(),
    isIPadApp(),
    getActiveSession().catch(() => null),
  ]);

  // First run after Google sign-in: collect the basics before anything else.
  // /welcome lives outside this group, so there's no redirect loop.
  if (!shell.onboarded) redirect("/welcome");

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const googleName =
    typeof meta.full_name === "string"
      ? meta.full_name
      : typeof meta.name === "string"
        ? meta.name
        : null;
  const live =
    activeSession && !activeSession.stale
      ? {
          id: activeSession.id,
          title: activeSession.title,
          startedAt: activeSession.startedAt,
          workingSets: activeSession.workingSets,
        }
      : null;

  return (
    <IPadAppProvider value={ipad}>
    <LiveWorkoutProvider value={live} read={activeSession}>
    <div data-app-shell="" className="relative isolate min-h-dvh">
      {/* The visor: the instrument grid, faint, fading down from the top,
          under a glow in the signal. Static, and it scrolls away with the
          page. */}
      <div aria-hidden className="hb-visor pointer-events-none absolute inset-x-0 top-0 -z-10 h-[30rem]" />
      <NativeBridge />
      <DeviceSync userId={user.id} unit={unit} accent={accentSwatch(accent)} />
      <PullToRefresh />
      <RealtimeSync userId={user.id} />
      <OfflineOutbox userId={user.id} />
      <ShardLayer />
      <AppNav
        userEmail={user.email}
        identity={{
          name: shell.displayName ?? googleName ?? user.email?.split("@")[0] ?? "Lifter",
        }}
      />
      <div className="md:pl-60">
        {/* From md the status bar is the only inset (an iPad's, in the app);
            it's zero in a browser. */}
        <main data-shard-content="" className="hb-ptr-content mx-auto w-full max-w-5xl px-4 min-[400px]:px-5 pt-[calc(env(safe-area-inset-top)+3.75rem)] pb-[calc(env(safe-area-inset-bottom)+7.5rem)] sm:px-6 md:pt-[calc(env(safe-area-inset-top)+2.5rem)] md:pb-[calc(env(safe-area-inset-bottom)+4rem)] lg:max-w-[80rem] lg:px-12">
          <WorkoutActivitySync activeSessionId={activeSession?.id ?? null} />
          {/* The iPad has no banner: its sidebar shows the workout under way. */}
          {activeSession && !ipad && <ResumeBanner session={activeSession} />}
          <PageTransition>{children}</PageTransition>
        </main>
      </div>
    </div>
    </LiveWorkoutProvider>
    </IPadAppProvider>
  );
}
