import { FattyMark } from "@/components/ui/fatty-mark";
import { SignInOptions } from "@/components/auth/sign-in-options";
import { SplitText } from "@/components/reactbits/split-text";
import { EXAMPLE, kgText, landingLadder } from "./landing-standards";

/** The rung the poster lights: the middle one. */
const LIT = 3;

/**
 * The landing's opening shot, a poster set in type: the five levels stacked
 * as a ladder, the ones below the lit rung filled, the ones above in outline,
 * with the example lift's numbers under it. The headline sets itself letter
 * by letter as the page opens, and scrolling away lifts the ladder off and
 * splits the headline apart into the climb (landing.css, "Hero"). Every move
 * is CSS; without them the poster simply stays put.
 */
export function LandingHero({
  error,
  deleted,
}: {
  error?: string;
  /** "apple": deleted, but Fatty couldn't take itself off the lifter's Apple ID. */
  deleted?: "yes" | "apple";
}) {
  const ladder = landingLadder();
  const lit = ladder[LIT - 1];
  return (
    <section aria-labelledby="hero-title" className="lp-hero relative isolate flex flex-col overflow-clip">
      {/* The accent's light behind the lit rung. */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{ background: "radial-gradient(60% 42% at 78% 30%, rgb(var(--accent-rgb) / 0.16), transparent 70%)" }}
      />

      <header className="relative flex items-center gap-2 px-5 pt-[calc(env(safe-area-inset-top)+1rem)] sm:px-8 lg:px-14 lg:pt-10 xl:px-20">
        <FattyMark className="size-4 text-accent" />
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-text">Fatty</span>
      </header>

      {/* The ladder: top level first, so it reads as one to climb. In the
          flow on a phone (so a short screen pushes the headline down rather
          than under it), at the poster's lower right on a desktop. */}
      <div
        aria-hidden
        className="lp-hero-ladder pointer-events-none relative flex flex-1 flex-col justify-center px-5 pt-8 sm:px-8 lg:absolute lg:block lg:pt-0 lg:bottom-[12svh] lg:right-14 lg:px-0 lg:text-right xl:right-20"
      >
        <ol className="font-display text-[clamp(1.75rem,11.5vw,3.5rem)] leading-[0.98] lg:text-[clamp(2.75rem,3.6vw,4rem)]">
          {[...ladder].reverse().map((r) => (
            <li
              key={r.key}
              className={
                r.n === LIT
                  ? "lp-rung text-accent"
                  : r.n < LIT
                    ? "lp-rung text-text/40"
                    : "lp-rung lp-rung-open"
              }
              style={{ animationDelay: `${120 + (r.n - 1) * 90}ms` }}
            >
              {r.name}
            </li>
          ))}
        </ol>
        <p className="lp-hero-up mt-4 text-[13px] leading-5 text-text/70 lg:mt-5 lg:text-[14px]" style={{ animationDelay: "620ms" }}>
          {kgText(lit.kg)} kg × {EXAMPLE.reps} on the bench, at {EXAMPLE.bodyweightKg} kg bodyweight:
          <br />
          {lit.name}.
        </p>
      </div>

      <div className="lp-hero-body relative flex flex-col justify-end px-5 pb-10 pt-12 sm:px-8 lg:max-w-[52rem] lg:flex-1 lg:justify-center lg:px-14 lg:pb-[10svh] lg:pt-10 xl:px-20">
        <h1
          id="hero-title"
          className="font-display text-[clamp(2.5rem,13.6vw,4.5rem)] leading-[0.9] text-text lg:text-[clamp(5rem,6.6vw,8.5rem)] lg:leading-[0.86]"
        >
          <span className="sr-only">Every lift has a level.</span>
          <span aria-hidden className="lp-hero-split-l block">
            <SplitText text="Every lift" delayMs={80} />
          </span>
          <span aria-hidden className="lp-hero-split-r block">
            <SplitText text="has a level." delayMs={330} />
          </span>
        </h1>
        <div className="lp-hero-copy">
          <p className="lp-hero-up mt-5 max-w-md text-[17px] leading-[1.45] text-text/75 lg:mt-7 lg:text-[19px]">
            A strength log for the gym floor. Log your sets, and each lift is measured against the standards for your
            bodyweight, age and sex, from Beginner to Elite.
          </p>
          <div className="lp-hero-up mt-8 max-w-sm lg:mt-10" style={{ animationDelay: "560ms" }}>
            {deleted && (
              <p className="mb-3 rounded-xl bg-surface px-4 py-3 text-[14px] text-text">
                Your account and everything in it has been deleted.
                {deleted === "apple" &&
                  " Fatty couldn't remove itself from your Apple ID: on your iPhone, open Settings, tap your name, then Sign-In & Security, Sign in with Apple, and remove Fatty there."}
              </p>
            )}
            {error === "auth" && (
              <p className="mb-3 rounded-xl bg-danger/10 px-4 py-3 text-[14px] text-danger">
                Sign-in didn&apos;t finish. Try again.
              </p>
            )}
            <SignInOptions
              webNote={
                <p className="mt-3 text-[13px] leading-5 text-muted">
                  Joined with Apple on your iPhone? Link Google in the app&apos;s Profile to sign in here.
                </p>
              }
            />
            <p className="mt-2 text-[13px] leading-5 text-muted">Private to you. Keeps logging with no signal.</p>
          </div>
        </div>
      </div>

      {/* Where the page goes from here; it fills as the poster leaves. */}
      <div aria-hidden className="lp-hero-cue pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] right-14 hidden items-center gap-3 text-[13px] text-muted lg:flex xl:right-20">
        <span>Scroll to climb the levels</span>
        <span className="relative h-px w-16 overflow-hidden bg-text/15">
          <span className="lp-hero-cue-fill absolute inset-0 origin-left bg-text/70" />
        </span>
      </div>
    </section>
  );
}
