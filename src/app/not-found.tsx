import Link from "next/link";
import { FattyMark } from "@/components/ui/fatty-mark";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <FattyMark className="size-6 text-accent" />
      <h1 className="mt-6 text-[2.25rem] font-bold leading-tight tracking-[-0.03em] text-text">Page not found</h1>
      <p className="mt-2 max-w-sm text-[15px] text-muted">
        This page doesn&apos;t exist, or it has moved.
      </p>
      <Link
        href="/dashboard"
        className="mt-8 inline-flex h-12 items-center rounded-xl bg-text px-5 text-[15px] font-medium text-bg transition-opacity active:opacity-75"
      >
        Go to your dashboard
      </Link>
    </main>
  );
}
