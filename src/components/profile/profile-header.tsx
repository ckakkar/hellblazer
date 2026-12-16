import Link from "next/link";
import { ProfileAvatar } from "./profile-avatar";
import { LevelTrack } from "@/components/levels/level-track";
import { LEVEL_NAMES } from "@/lib/strength-levels";
import type { OverallLevel } from "@/lib/strength-levels";
import { cn } from "@/lib/utils";

/** One measurement on the tape: "Height 180 cm". */
export type TapeFigure = { label: string; value: string | null; unit?: string };

/* The profile opens on the lifter: their name in the wide cut, first name
   over the rest; their strength level, which opens every lift's on
   Progress; and their measurements, height, weight and age, ruled off under
   it. The account picture, when there is one, is a small mark beside the
   address, not a cover-photo avatar. */
export function ProfileHeader({
  name,
  email,
  avatarUrl,
  level,
  tape,
  className,
}: {
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  level: OverallLevel | null;
  tape: TapeFigure[];
  className?: string;
}) {
  const shown = (name ?? email?.split("@")[0] ?? "Unnamed lifter").trim();
  const [first, ...rest] = shown.split(/\s+/);
  const initial = shown.charAt(0).toUpperCase() || "?";
  const measured = tape.some((f) => f.value !== null);

  return (
    <header className={cn("px-1", className)}>
      <p className="flex min-w-0 items-center gap-2 text-[13px] text-muted">
        {avatarUrl && (
          <ProfileAvatar src={avatarUrl} initial={initial} className="size-6 shrink-0 text-[11px] ring-1 ring-text/20" />
        )}
        <span className="truncate">{email}</span>
      </p>
      <h1 className="font-display mt-4 text-[clamp(2.75rem,15vw,4.25rem)] leading-[0.88] text-text [overflow-wrap:anywhere] lg:text-[6.5rem]">
        {first}
        {rest.length > 0 && (
          <>
            <br />
            {rest.join(" ")}
          </>
        )}
      </h1>

      <Link
        href="/progress#levels"
        className="-mx-2 mt-6 block rounded-xl px-2 py-2 transition-colors hover:bg-text/[0.03] active:bg-text/[0.07] sm:max-w-md lg:max-w-lg"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[13px] text-muted">Strength level</span>
          <span className="text-[15px] font-medium text-text">{level ? LEVEL_NAMES[level.level] : "No level yet"}</span>
        </span>
        <LevelTrack score={level?.score ?? null} thin className="mt-2" />
      </Link>

      {/* The measurements. Missing ones are a prompt, not dashes. */}
      {measured ? (
        <dl className="mt-5 grid grid-cols-3 divide-x divide-text/[0.08] border-y border-text/[0.12] py-4 sm:max-w-md lg:max-w-lg">
          {tape.map((f) => (
            <div key={f.label} className="min-w-0 px-3 first:pl-0 lg:px-5 lg:first:pl-0">
              <dt className="text-[13px] text-muted">{f.label}</dt>
              <dd className="mt-1.5 whitespace-nowrap leading-none">
                {f.value === null ? (
                  <a href="#about-you" className="text-[13px] text-muted underline decoration-text/25 underline-offset-4">
                    Add
                  </a>
                ) : (
                  <>
                    <span className="font-display text-[1.375rem] text-text min-[400px]:text-[1.5rem] lg:text-[2rem]">
                      {f.value}
                    </span>
                    {f.unit && <span className="ml-1 text-[13px] text-muted">{f.unit}</span>}
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <a
          href="#about-you"
          className="mt-5 block border-y border-text/[0.12] py-4 text-[15px] text-muted sm:max-w-md"
        >
          Add your height, weight and age.
        </a>
      )}
    </header>
  );
}
