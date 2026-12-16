"use client";

import { deviceName, isAppleTouchDevice } from "@/lib/device";
import { useEffect, useState } from "react";
import { useAction } from "@/lib/use-action";
import { Bell, Loader2, Send, Share, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isNativeApp } from "@/lib/native";
import { Switch } from "@/components/ui/switch";
import {
  deletePushSubscription,
  savePushSubscription,
  sendTestPush,
  setReminderHour,
} from "@/lib/actions/push";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type Status = "loading" | "unsupported" | "ios-install" | "ready";

/** Saves this browser's subscription under the account signed in. */
function claim(sub: PushSubscription) {
  const json = sub.toJSON();
  return savePushSubscription({
    endpoint: sub.endpoint,
    p256dh: json.keys?.p256dh ?? "",
    auth: json.keys?.auth ?? "",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    userAgent: navigator.userAgent.slice(0, 500),
  });
}

/** The service worker's registration, or null when none turns up in time.
 *  `serviceWorker.ready` alone never settles if registration failed (private
 *  mode, a blocked script), which left this card spinning forever. */
function workerRegistration(timeoutMs = 4000): Promise<ServiceWorkerRegistration | null> {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ]);
}

/** When the daily run (16:00 UTC, vercel.json) lands here: "9:30 pm". */
function reminderTime(): string {
  const run = new Date();
  run.setUTCHours(16, 0, 0, 0);
  return run.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function NotificationsManager({
  reminderHour,
  vapidPublicKey,
}: {
  reminderHour: number | null;
  vapidPublicKey: string;
}) {
  const [status, setStatus] = useState<Status>("loading");
  const [subscribed, setSubscribed] = useState(false);
  const [hour, setHour] = useState<number | null>(reminderHour);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // A failed save says so and puts the switch back (useAction).
  const [, startSaving] = useAction("change the reminder");

  useEffect(() => {
    let cancelled = false;
    const detect = async () => {
      // The iOS app pushes through APNs, not the browser's Web Push.
      if (isNativeApp()) {
        const { nativePushEnabled } = await import("@/lib/native-push");
        const on = await nativePushEnabled().catch(() => false);
        if (!cancelled) {
          setSubscribed(on);
          setStatus("ready");
        }
        return;
      }
      const supported =
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;
      if (!supported) {
        const isIOS = isAppleTouchDevice();
        const standalone =
          window.matchMedia?.("(display-mode: standalone)").matches ||
          (navigator as unknown as { standalone?: boolean }).standalone === true;
        if (!cancelled) {
          setStatus(isIOS && !standalone ? "ios-install" : "unsupported");
        }
        return;
      }
      const reg = await workerRegistration();
      if (!reg) {
        if (!cancelled) setStatus("unsupported");
        return;
      }
      try {
        const sub = await reg.pushManager.getSubscription();
        if (!cancelled) setSubscribed(!!sub);
        // On means on for this account: the subscription may have been
        // saved under whoever used this browser before. Saving it claims it.
        if (sub) void claim(sub).catch(() => {});
      } catch {
        // ignore: treat as not subscribed
      }
      if (!cancelled) setStatus("ready");
    };
    void detect();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Turns the daily reminder on the first time notifications are enabled. */
  async function defaultReminderOn() {
    if (hour == null) {
      setHour(18);
      await setReminderHour({ hour: 18 });
    }
  }

  async function enableInApp() {
    setBusy(true);
    setMsg(null);
    try {
      const { enableNativePush } = await import("@/lib/native-push");
      const problem = await enableNativePush();
      if (problem) {
        setMsg(problem);
        return;
      }
      setSubscribed(true);
      await defaultReminderOn();
      setMsg("Notifications on. We'll nudge you when it's time to train.");
    } catch {
      setMsg("Couldn't enable notifications. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function enable() {
    if (isNativeApp()) return enableInApp();
    if (!vapidPublicKey) {
      setMsg("Push isn't configured on the server yet.");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setMsg("Notifications are blocked: allow them in your device settings.");
        return;
      }
      const reg = await workerRegistration();
      if (!reg) {
        setMsg("Couldn't reach the app's background worker. Reload and try again.");
        return;
      }
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        }));
      await claim(sub);
      setSubscribed(true);
      await defaultReminderOn();
      setMsg("Notifications on. We'll nudge you when it's time to train.");
    } catch {
      setMsg("Couldn't enable notifications. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setMsg(null);
    try {
      if (isNativeApp()) {
        const { disableNativePush } = await import("@/lib/native-push");
        await disableNativePush();
        setSubscribed(false);
        setMsg(`Notifications turned off on this ${deviceName()}.`);
        return;
      }
      const reg = await workerRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await deletePushSubscription({ endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      setSubscribed(false);
      setMsg("Notifications turned off on this device.");
    } catch {
      setMsg("Couldn't turn off. Try again.");
    } finally {
      setBusy(false);
    }
  }

  /** A test to this device alone, so "sent" means this one works. */
  async function test() {
    setBusy(true);
    setMsg(null);
    try {
      let target: { token?: string; endpoint?: string } = {};
      if (isNativeApp()) {
        const { thisPhoneToken } = await import("@/lib/native-push");
        target = { token: thisPhoneToken() ?? "" };
      } else {
        const reg = await workerRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        target = { endpoint: sub?.endpoint ?? "" };
      }
      const r = await sendTestPush(target);
      setMsg(
        r.ok
          ? `Test sent to this ${deviceName()}: check your notifications.`
          : r.error === "no_subscription"
            ? `Enable notifications on this ${deviceName()} first.`
            : r.error === "lookup_failed"
              ? "Couldn't check this device's notifications. Try again in a moment."
            : r.error === "not_configured"
              ? "Push isn't configured on the server yet."
              : `Couldn't reach this ${deviceName()}. Try again, or turn notifications off and on.`,
      );
    } catch {
      setMsg("Couldn't send the test. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function changeReminder(on: boolean) {
    const value = on ? 18 : null;
    const before = hour;
    setHour(value);
    startSaving(
      async () => {
        await setReminderHour({ hour: value });
      },
      () => setHour(before),
    );
  }

  if (status === "loading") {
    return (
      <div className="flex h-10 items-center text-sm text-muted">
        <Loader2 className="mr-2 size-4 animate-spin" /> Checking support…
      </div>
    );
  }

  if (status === "unsupported") {
    return (
      <p className="text-sm text-muted">
        This browser doesn&apos;t support push notifications.
      </p>
    );
  }

  if (status === "ios-install") {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-surface-2/60 p-4">
        <Smartphone className="mt-0.5 size-5 shrink-0 text-muted" />
        <div className="text-sm text-muted">
          <p className="font-medium text-text">Add to Home Screen first</p>
          <p className="mt-1">
            On iPhone and iPad, notifications only work in the installed app. Tap{" "}
            <Share className="inline size-3.5 align-text-bottom" /> Share →{" "}
            <span className="text-text">Add to Home Screen</span>, then open
            Fatty from its icon and come back here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      {!subscribed ? (
        <div className="flex flex-col gap-2">
          <Button onClick={enable} disabled={busy} className="w-full sm:w-auto">
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Bell className="size-4" />
            )}
            Enable notifications
          </Button>
          <p className="text-xs text-muted">
            A nudge on days your programmed workout is due.
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 text-sm text-text">
            <span className="flex size-6 items-center justify-center rounded-[3px] bg-text/[0.08] text-text">
              <Bell className="size-3.5" />
            </span>
            Notifications are on for this device.
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-2/60 px-4 py-3">
            <div className="min-w-0">
              <div className="text-sm text-text">Daily workout reminder</div>
              <div className="mt-0.5 text-xs text-muted">
                A once-a-day nudge when a workout is due and not yet logged, around {reminderTime()}{" "}
                your time.
              </div>
            </div>
            <Switch
              checked={hour != null}
              onChange={(on) => changeReminder(on)}
              label="Daily workout reminder"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={test} disabled={busy}>
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
              Send test
            </Button>
            <Button variant="ghost" size="sm" onClick={disable} disabled={busy}>
              Turn off
            </Button>
          </div>
        </>
      )}

      {msg && <p className="text-xs text-muted">{msg}</p>}
    </div>
  );
}
