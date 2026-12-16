import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { LandingClimb } from "@/components/landing/landing-climb";
import { LandingFinale, LandingStatement } from "@/components/landing/landing-finale";
import { LandingHero } from "@/components/landing/landing-hero";
import { LandingRounds } from "@/components/landing/landing-rounds";
import "@/components/landing/landing.css";

/**
 * The landing, told as a climb: the five levels set as a poster, one lift
 * taken up them level by level as the page scrolls, what a level is made of,
 * three cards dealt as a deck, and the bottom rung to start from. Every
 * number on it comes from the app's own standards. The motion is
 * scroll-driven CSS (no script per frame); without it, or with reduced
 * motion, every section sits in its final state.
 */
export default async function Landing({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; deleted?: string }>;
}) {
  const user = await getUser();
  if (user) redirect("/dashboard");
  const { error, deleted } = await searchParams;

  return (
    // The landing is the programme's cover: printed black in either theme.
    <main className="hb-plate min-h-dvh overflow-x-clip bg-bg">
      <LandingHero error={error} deleted={deleted === "apple" ? "apple" : deleted === "1" ? "yes" : undefined} />
      <LandingClimb />
      <LandingStatement />
      <LandingRounds />
      <LandingFinale />
    </main>
  );
}
