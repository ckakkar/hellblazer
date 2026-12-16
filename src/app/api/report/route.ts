import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Where the app says something went wrong, so a run of failures after a
 * release shows up in the server's logs (one JSON line each, "hb-report")
 * instead of only on lifters' screens. Only what failed and where: a kind
 * from a fixed list, the page's route with its ids masked, the app's
 * version. Never who, never workout content, names or Health readings
 * (src/lib/report.ts sends them; the privacy page says so). The browser's
 * Content-Security-Policy violation reports land here too.
 */
const KINDS = [
  "action-failed",
  "set-save-failed",
  "finish-failed",
  "note-save-failed",
  "outbox-dropped",
  "outbox-stuck",
  "render-error",
] as const;

const reportSchema = z.object({
  kind: z.enum(KINDS),
  route: z.string().max(120),
  /** A short code: the action's name ("start the workout"), an error class. */
  code: z.string().max(80).optional(),
  version: z.string().max(20).optional(),
});

/** Ids out of a path: /log/3f2… becomes /log/:id. */
const mask = (path: string) => path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id").slice(0, 120);

/** Reports are a few hundred bytes; anything over this is cut off unread. */
const MAX_BYTES = 8000;

/** The body up to MAX_BYTES, or null past it, read no further than that
 *  whatever Content-Length says (or doesn't). */
async function boundedText(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (declared > MAX_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function POST(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  const text = await boundedText(request).catch(() => "");
  if (text === null) return new NextResponse(null, { status: 413 });
  try {
    if (type.includes("csp-report") || type.includes("reports+json")) {
      const body = JSON.parse(text);
      const r = Array.isArray(body) ? body[0]?.body : body["csp-report"];
      if (r) {
        console.warn(
          JSON.stringify({
            hb: "report",
            kind: "csp",
            directive: String(r["violated-directive"] ?? r.effectiveDirective ?? "").slice(0, 60),
            blocked: String(r["blocked-uri"] ?? r.blockedURL ?? "").replace(/\?.*$/, "").slice(0, 120),
            route: mask(new URL(String(r["document-uri"] ?? r.documentURL ?? "/"), "https://x").pathname),
          }),
        );
      }
      return new NextResponse(null, { status: 204 });
    }
    const v = reportSchema.parse(JSON.parse(text));
    console.warn(JSON.stringify({ hb: "report", ...v, route: mask(v.route) }));
  } catch {
    // A malformed report is dropped; there's nothing to tell the sender.
  }
  return new NextResponse(null, { status: 204 });
}
