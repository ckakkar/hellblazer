"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Loader2, Ruler, User } from "lucide-react";
import { FattyMark } from "@/components/ui/fatty-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Stepper, Step } from "@/components/reactbits/stepper";
import { cn, selectAllOnFocus } from "@/lib/utils";
import { todayLocalISO } from "@/lib/local-date";
import { fromDisplayWeight, type Unit } from "@/lib/units";
import { completeOnboarding } from "@/lib/actions/profile";
import { ageOn, birthdayBounds, isAcceptedBirthday } from "@/lib/age";
import { LEVELS, LEVEL_NAMES } from "@/lib/strength-levels";
import { useAction } from "@/lib/use-action";

type Sex = "male" | "female" | "other";

const SEXES: { value: Sex; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

/** Trim to null so an untouched optional field stores as null, not "". */
function orNull(s: string): string | null {
  const t = s.trim();
  return t.length > 0 ? t : null;
}

function numOrNull(s: string): number | null {
  const n = Number(s.trim());
  return s.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
}

export function WelcomeFlow({
  suggestedName,
  email,
  unit,
  today,
}: {
  suggestedName: string;
  email: string;
  unit: Unit;
  /** The lifter's local date (yyyy-MM-dd), for the birthday picker's range. */
  today: string;
}) {
  const router = useRouter();
  const [saving, startSave] = useAction("save your profile");
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(suggestedName);
  const [sex, setSex] = useState<Sex | null>(null);
  const [birthday, setBirthday] = useState("");
  const bounds = birthdayBounds(today);
  const age = birthday && isAcceptedBirthday(birthday, today) ? ageOn(birthday, today) : null;
  const [height, setHeight] = useState("");
  const [bodyweight, setBodyweight] = useState("");

  const heightCm = numOrNull(height);
  const heightError = heightCm !== null && (heightCm < 80 || heightCm > 260) ? "Between 80 and 260 cm." : null;
  const bwTyped = numOrNull(bodyweight);
  const bwKg = bwTyped == null ? null : fromDisplayWeight(bwTyped, unit);
  const bwError = bwKg !== null && (bwKg < 20 || bwKg > 400) ? `That doesn't look like a bodyweight in ${unit}.` : null;
  const birthdayError = birthday && age == null ? "Pick a birthday between 10 and 100 years ago." : null;

  /**
   * Finish, or skip: skipping keeps what's valid and leaves out the rest,
   * so it always gets you in.
   */
  function finish(skip = false) {
    setError(null);
    startSave(async () => {
      const details = {
        displayName: orNull(name),
        sex,
        birthDate: age != null ? birthday : null,
        heightCm: skip && heightError ? null : heightCm,
        // Canonical storage is kg: convert whatever unit they typed in.
        bodyweightKg: skip && bwError ? null : bwKg,
        localDate: todayLocalISO(),
      };
      const res = await completeOnboarding(details);
      if (!res.ok) {
        setError(
          res.error === "save"
            ? "Couldn't save your details. Check your connection and try again."
            : "Something in there didn't look right: check your details.",
        );
        return;
      }
      router.replace("/dashboard");
    });
  }

  return (
    // Outside the (app) layout, so safe-area insets are handled here: the notch
    // at the top and the home indicator at the bottom. `justify-center` only
    // once there's room, so a small screen with the keyboard up scrolls
    // normally instead of clipping the step.
    <main
      className="relative flex min-h-dvh flex-col items-center justify-center px-5"
      style={{
        paddingTop: "calc(env(safe-area-inset-top) + 2rem)",
        paddingBottom: "calc(env(safe-area-inset-bottom) + 2rem)",
      }}
    >
      <div className="grid w-full max-w-5xl grid-cols-1 overflow-hidden lg:grid-cols-[1.12fr_0.88fr] lg:rounded-3xl lg:bg-surface">
        {/* On a desktop, what the details are for: the five levels each
            lift is read against. */}
        <section className="relative hidden min-h-[42rem] flex-col justify-end bg-bg p-10 lg:flex">
          <ol className="mb-10 max-w-sm divide-y divide-text/[0.08] border-y border-text/[0.12]">
            {LEVELS.map((level, i) => (
              <li key={level} className="flex items-center gap-4 px-1 py-3">
                <span className="flex w-24 shrink-0 gap-0.5" aria-hidden>
                  {LEVELS.map((l, j) => (
                    <span key={l} className={cn("h-1 flex-1 rounded-[3px]", j <= i ? "bg-accent" : "bg-text/[0.12]")} />
                  ))}
                </span>
                <span className="text-[15px] text-text">{LEVEL_NAMES[level]}</span>
              </li>
            ))}
          </ol>
          <div className="font-display text-5xl leading-[1] text-text">Set up your profile.</div>
          <p className="mt-3 max-w-sm text-[15px] leading-6 text-muted">
            Each of your main lifts gets a level, Beginner to Elite, read against lifters of your sex, age and
            bodyweight. Everything here is optional and you can change it later.
          </p>
        </section>

        <div className="w-full sm:p-7 lg:flex lg:flex-col lg:justify-center">
        <div className="mb-8 lg:hidden">
          <FattyMark className="mb-6 size-6 text-accent" />
          <h1 className="text-[2.25rem] font-bold leading-[1.05] tracking-[-0.03em] text-text">
            Set up your profile
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-muted">
            A few details your strength levels are measured against. All
            optional, all editable later.
          </p>
        </div>

        <div className="cy-frame p-5 [--cut:14px] sm:p-6 lg:[clip-path:none] lg:bg-transparent lg:p-0 lg:before:hidden">
          <Stepper
            disableStepIndicators={saving}
            renderFooter={({ isFirstStep, isLastStep, back, next }) => (
              <div className="flex items-center gap-3">
                {!isFirstStep && (
                  <Button variant="ghost" onClick={back} disabled={saving}>
                    Back
                  </Button>
                )}
                <Button
                  className="ml-auto"
                  disabled={saving}
                  // The form stays until the save lands and the dashboard
                  // takes over: a refusal shows here,
                  // with the fields and Finish still in reach.
                  onClick={() => (isLastStep ? finish() : next())}
                >
                  {saving ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : isLastStep ? (
                    <Check className="size-4" />
                  ) : null}
                  {isLastStep ? "Finish" : "Continue"}
                </Button>
              </div>
            )}
          >
            {/* 1: identity */}
            <Step>
              <FieldLabel htmlFor="welcome-name" icon={<User className="size-3.5" />}>
                What should we call you?
              </FieldLabel>
              <Input
                id="welcome-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
                maxLength={60}
              />
              <p className="mt-2 text-[13px] leading-5 text-muted">
                {email ? `Signed in as ${email}.` : "Private to your account."}
              </p>
            </Step>

            {/* 2: demographics */}
            <Step>
              <FieldLabel id="welcome-sex">Sex</FieldLabel>
              <div role="radiogroup" aria-labelledby="welcome-sex" className="grid grid-cols-3 gap-2">
                {SEXES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    role="radio"
                    aria-checked={sex === s.value}
                    onClick={() => setSex(sex === s.value ? null : s.value)}
                    className={cn(
                      "h-11 rounded-xl text-[15px] font-medium transition-colors",
                      sex === s.value ? "bg-text text-bg" : "bg-surface-2 text-muted hover:text-text",
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="mt-5">
                <FieldLabel htmlFor="welcome-birthday">
                  Birthday
                  {age != null && <span className="tnum font-normal text-muted">, age {age}</span>}
                </FieldLabel>
                <Input
                  id="welcome-birthday"
                  type="date"
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                  min={bounds.min}
                  max={bounds.max}
                  aria-invalid={birthdayError ? true : undefined}
                  aria-describedby={birthdayError ? "welcome-birthday-error" : undefined}
                />
                {birthdayError && (
                  <p id="welcome-birthday-error" className="mt-2 text-[13px] leading-5 text-danger">
                    {birthdayError}
                  </p>
                )}
              </div>

              <p className="mt-3 text-[13px] leading-5 text-muted">
                Strength standards depend on sex and age. Left out, your levels
                use the middle of the men&apos;s and women&apos;s standards.
              </p>
            </Step>

            {/* 3: measurements */}
            <Step>
              <FieldLabel htmlFor="welcome-height" icon={<Ruler className="size-3.5" />}>
                Height
              </FieldLabel>
              <div className="relative">
                <Input
                  id="welcome-height"
                  aria-invalid={heightError ? true : undefined}
                  aria-describedby={heightError ? "welcome-height-error" : undefined}
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  inputMode="decimal"
                  type="number"
                  onFocus={selectAllOnFocus}
                  placeholder="Centimetres"
                  min={80}
                  max={260}
                  className="pr-12"
                />
                <span className="tnum pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] text-muted">
                  cm
                </span>
              </div>
              {heightError && (
                <p id="welcome-height-error" className="mt-2 text-[13px] leading-5 text-danger">
                  {heightError}
                </p>
              )}

              <div className="mt-5">
                <FieldLabel htmlFor="welcome-bodyweight">Bodyweight</FieldLabel>
                <div className="relative">
                  <Input
                    id="welcome-bodyweight"
                    aria-invalid={bwError ? true : undefined}
                    aria-describedby="welcome-bodyweight-note"
                    value={bodyweight}
                    onChange={(e) => setBodyweight(e.target.value)}
                    inputMode="decimal"
                    type="number"
                    onFocus={selectAllOnFocus}
                    placeholder={`Your current weight in ${unit}`}
                    className="pr-12"
                  />
                  <span className="tnum pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] text-muted">
                    {unit}
                  </span>
                </div>
                <p id="welcome-bodyweight-note" className={cn("mt-2 text-[13px] leading-5", bwError ? "text-danger" : "text-muted")}>
                  {bwError ??
                    "Levels are measured against your bodyweight: without it, your lifts don't get one."}
                </p>
              </div>

            </Step>
          </Stepper>
        </div>

        {/* Under the steps, not in the last one: Skip can fail from any step. */}
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
            {error}
          </p>
        )}

        <button
          onClick={() => finish(true)}
          disabled={saving}
          className="mx-auto mt-6 block text-[14px] text-muted underline-offset-4 transition-colors hover:text-text hover:underline disabled:opacity-50"
        >
          Skip for now
        </button>
        </div>
      </div>
    </main>
  );
}

/** A field's name, tied to its input (`htmlFor`), or a group's (`id`). */
function FieldLabel({
  children,
  icon,
  htmlFor,
  id,
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
  htmlFor?: string;
  id?: string;
}) {
  const className = "mb-2 flex items-center gap-1.5 text-[13px] font-medium text-muted";
  return htmlFor ? (
    <label htmlFor={htmlFor} className={className}>
      {icon}
      {children}
    </label>
  ) : (
    <div id={id} className={className}>
      {icon}
      {children}
    </div>
  );
}
