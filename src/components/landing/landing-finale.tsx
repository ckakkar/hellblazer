import Link from "next/link";
import { SignInOptions } from "@/components/auth/sign-in-options";
import { ScrollExpand } from "@/components/reactbits/scroll-expand";
import { ScrollFloat } from "@/components/reactbits/scroll-float";
import { ScrollReveal } from "@/components/reactbits/scroll-reveal";
import { LevelTrack } from "@/components/levels/level-track";
import { EXAMPLE, kgText, landingLadder } from "./landing-standards";

/** The line between the climb and the cards: what a level is made of, lit word by word. */
export function LandingStatement() {
  return (
    <section aria-label="How levels work" className="px-5 py-[16svh] sm:px-8 lg:px-14 lg:py-[22svh] xl:px-20">
      <ScrollReveal
        as="p"
        text="Every set you log is on the record. Last time's numbers sit beside today's, each lift's level moves with its best set, and the weeks you show up add up."
        className="max-w-[22ch] text-[clamp(2rem,8.6vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.035em] text-text sm:max-w-[26ch] lg:max-w-[30ch] lg:text-[clamp(3rem,4.6vw,4.75rem)]"
      />
    </section>
  );
}

/**
 * The foot of the page bookends the ladder at the top: the bottom rung, lit,
 * its frame opening out to full bleed as it arrives, under the one
 * instruction there is. Then the way in, again, for whoever read this far.
 */
export function LandingFinale() {
  const [first, second] = landingLadder();
  return (
    <>
      <section aria-label="Start" className="pt-[4svh]">
        <ScrollExpand className="lp-finale-frame">
          <div className="hb-plate relative isolate h-[88svh] min-h-[30rem] overflow-hidden bg-bg lg:h-[96svh]">
            {/* The instrument grid the first rung stands on. */}
            <div aria-hidden className="cy-grid absolute inset-0 -z-20 [mask-image:linear-gradient(to_top,#000_25%,transparent_85%)]" />
            {/* The first of five rungs, lit; the rest still to climb. */}
            <span
              aria-hidden
              className="lp-outline tnum font-display pointer-events-none absolute -right-[4vw] top-[6%] -z-10 text-[clamp(22rem,92vw,52rem)] leading-[0.8]"
            >
              1
            </span>
            <div className="flex h-full flex-col justify-end px-5 pb-[8svh] sm:px-8 lg:px-14 lg:pb-[12svh] xl:px-20">
              <div aria-hidden className="mb-8 max-w-xl lg:mb-10">
                <LevelTrack score={0} />
              </div>
              <p className="text-[15px] text-text/75">
                Level 1 of 5, {first.name}. Novice is {kgText(second.kg)} kg × {EXAMPLE.reps} on the bench, at{" "}
                {EXAMPLE.bodyweightKg} kg.
              </p>
              <ScrollFloat
                as="h2"
                text={"Start at\nthe bottom."}
                className="mt-3 text-[clamp(3rem,14.5vw,4.75rem)] font-bold uppercase leading-[0.9] text-text lg:text-[clamp(5.5rem,7.8vw,9.5rem)] lg:leading-[0.86]"
              />
            </div>
          </div>
        </ScrollExpand>
      </section>

      <section aria-label="Sign in" className="px-5 pb-16 pt-12 sm:px-8 lg:grid lg:grid-cols-12 lg:items-end lg:gap-10 lg:px-14 lg:pb-24 lg:pt-16 xl:px-20">
        <p className="max-w-md text-[19px] leading-[1.4] text-text/80 lg:col-span-7 lg:text-[22px]">
          Sign in, log a workout, and see where each lift stands.
        </p>
        <div className="mt-6 max-w-sm lg:col-span-5 lg:mt-0 lg:w-full lg:justify-self-end">
          <SignInOptions />
        </div>
      </section>

      <footer className="flex items-center justify-between gap-4 px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-4 text-[13px] text-muted sm:px-8 lg:px-14 xl:px-20">
        <span className="flex items-center gap-4">
          <span className="cy-label text-text">Fatty</span>
          <Link href="/privacy" className="underline-offset-4 hover:text-text hover:underline">
            Privacy
          </Link>
          <Link href="/support" className="underline-offset-4 hover:text-text hover:underline">
            Support
          </Link>
        </span>
        <span>
          App by{" "}
          <a
            href="https://kkrwhofrags.xyz"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text underline-offset-4 hover:underline"
          >
            Cyrus
          </a>
        </span>
      </footer>
    </>
  );
}
