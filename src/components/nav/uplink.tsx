"use client";

import { useEffect, useState } from "react";
import { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { clearMarkedWaiting, newProbeId, setLinkWaiting, useWaitingHref } from "./route-signal";
import { titleFor } from "./nav-titles";

/**
 * Inside a `Link`: reports the link as waiting while Next is still fetching
 * the page it opens (a route that wasn't prefetched), so the uplink bar can
 * show it. Renders nothing.
 */
export function LinkProbe({ href }: { href?: string }) {
  const { pending } = useLinkStatus();
  const [id] = useState(newProbeId);
  useEffect(() => {
    if (!pending) return;
    setLinkWaiting(id, href ?? null);
    return () => setLinkWaiting(id, false);
  }, [pending, id, href]);
  return null;
}

/**
 * The uplink: a tap that has to wait on the server shows at once, as a line
 * scanning under the top bar (from `md`, across the top of the page) and
 * where it's going ("› Progress"), so a page that's slow to come never looks
 * like it ignored the tap. It holds back a beat before showing (CSS), so a
 * page that's ready by then never flashes it. Gone the moment the page (or
 * its loader) is on screen. The one other repeating animation besides the
 * loader's, and only while something loads.
 */
export function Uplink() {
  const href = useWaitingHref();
  const pathname = usePathname();
  useEffect(() => clearMarkedWaiting(), [pathname]);
  const on = href !== undefined;
  // Keeps the last destination's name while the bar fades out.
  const [label, setLabel] = useState("");
  const next = href === undefined ? label : href ? titleFor(href) : "";
  if (next !== label) setLabel(next);
  return (
    <div aria-hidden data-on={on ? "" : undefined} className="hb-uplink pointer-events-none fixed z-[31]">
      <div className="hb-uplink-track">
        <i />
      </div>
      <p className="hb-uplink-label cy-label text-signal">
        <span className="text-signal/60">Uplink</span>
        {label && <span> › {label}</span>}
      </p>
    </div>
  );
}
