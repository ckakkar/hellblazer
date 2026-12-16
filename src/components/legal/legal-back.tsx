"use client";

import { useInApp } from "@/components/in-app";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { FattyMark } from "@/components/ui/fatty-mark";

/**
 * Top of the Privacy and Support pages. On the website, the brand, linking
 * home. In the iOS app these pages are pushed from Settings (or the sign-in
 * screen), so they get a back button like any pushed screen.
 */
export function LegalBack() {
  const router = useRouter();
  const inApp = useInApp();
  if (inApp) {
    return (
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
        className="-ml-2 flex h-11 items-center pr-3 text-[17px] text-text active:opacity-60"
      >
        <ChevronLeft className="-mr-0.5 size-7" strokeWidth={2.25} />
        Back
      </button>
    );
  }
  return (
    <Link href="/" className="inline-flex items-center gap-2 text-text">
      <FattyMark className="size-4 text-accent" />
      <span className="text-[15px] font-semibold tracking-[-0.02em]">Fatty</span>
    </Link>
  );
}
