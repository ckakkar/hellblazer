import { FattyMark } from "@/components/ui/fatty-mark";
import { SignInOptions } from "@/components/auth/sign-in-options";
import { GlyphField } from "@/components/reactbits/glyph-field";
import { SplitText } from "@/components/reactbits/split-text";
import { EXAMPLE, kgText, landingLadder } from "./landing-standards";

/** The rung the poster lights: the middle one. */
const LIT = 3;

/**
 * The landing's opening shot, a poster set in type over a field of flickering
 * glyphs (GlyphField, the one canvas in the app): the five levels stacked as
 * a ladder and numbered, the ones below the lit rung filled, the ones above
 * in outline, with the example lift's numbers under it. The headline sets itself letter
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
      {/* The glyph field, faded out under the headline, then the accent's
          light behind the lit rung. */}
      <div aria-hidden className="lp-glyphs absolute inset-0 -z-10">
        <GlyphField />
      </div>
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{ background: "radial-gradient(55% 40% at 78% 30%, rgb(var(--accent-rgb) / 0.12), transparent 70%)" }}
      />

      <header className="relative flex items-center gap-2 px-5 pt-[calc(env(safe-area-inset-top)+1rem)] sm:px-8 lg:px-14 lg:pt-10 xl:px-20">
        <FattyMark className="size-4 text-accent" />
        <span className="cy-label text-[12px] tracking-[0.22em] text-text">Fatty</span>
      </header>

      {/* The ladder: top level first, so it reads as one to climb. In the
          flow on a phone (so a short screen pushes the headline down rather
          than under it), at the poster's lower right on a desktop. */}
      <div
        aria-hidden
        className="lp-hero-ladder pointer-events-none relative flex flex-1 flex-col justify-center px-5 pt-8 sm:px-8 lg:absolute lg:block lg:pt-0 lg:bottom-[12svh] lg:right-14 lg:px-0 lg:text-right xl:right-20"
      >
        <ol className="text-[clamp(1.5rem,9.6vw,3.25rem)] font-bold uppercase leading-[1.02] tracking-[-0.005em] lg:text-[clamp(2.5rem,3.3vw,3.75rem)]">
          {[...ladder].reverse().map((r) => (
            <li
              key={r.key}
              className={
                r.n === LIT
                  ? "lp-rung flex items-center lg:justify-end cy-glow text-accent"
                  : r.n < LIT
                    ? "lp-rung flex items-center lg:justify-end text-signal/55"
                    : "lp-rung flex items-center lg:justify-end lp-rung-open"
              }
              style={{ animationDelay: `${120 + (r.n - 1) * 90}ms` }}
            >
              <span className="cy-label mr-3 shrink-0 text-signal/70 [-webkit-text-stroke:0] [text-shadow:none] lg:order-last lg:ml-4 lg:mr-0">
                0{r.n}
              </span>
              {r.name}
            </li>
          ))}
        </ol>
        <p className="lp-hero-up mt-4 text-[13px] leading-5 text-text/75 lg:mt-5 lg:text-[14px]" style={{ animationDelay: "620ms" }}>
          {kgText(lit.kg)} kg × {EXAMPLE.reps} on the bench, at {EXAMPLE.bodyweightKg} kg bodyweight:
          <br />
          {lit.name}.
        </p>
      </div>

      <div className="lp-hero-body relative flex flex-col justify-end px-5 pb-10 pt-12 sm:px-8 lg:max-w-[52rem] lg:flex-1 lg:justify-center lg:px-14 lg:pb-[10svh] lg:pt-10 xl:px-20">
        <h1
          id="hero-title"
          className="text-[clamp(2.25rem,12.2vw,4.25rem)] font-bold uppercase leading-[0.92] tracking-[-0.01em] text-text lg:text-[clamp(4.5rem,6vw,7.75rem)] lg:leading-[0.88]"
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
              <p className="cy-frame mb-3 px-4 py-3 text-[14px] text-text [--cut:8px]">
                Your account and everything in it has been deleted.
                {deleted === "apple" &&
                  " Fatty couldn't remove itself from your Apple ID: on your iPhone, open Settings, tap your name, then Sign-In & Security, Sign in with Apple, and remove Fatty there."}
              </p>
            )}
            {error === "auth" && (
              <p className="cy-frame mb-3 px-4 py-3 text-[14px] text-danger [--cut:8px] [--frame:var(--color-danger)]">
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
        <span className="relative h-px w-16 overflow-hidden bg-signal/20">
          <span className="lp-hero-cue-fill absolute inset-0 origin-left bg-signal" />
        </span>
      </div>
    </section>
  );
}
