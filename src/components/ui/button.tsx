import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/* Primary is bone on black: the strongest contrast in the palette, and not
   the accent, which is reserved for what is live. `accent` exists for the one
   action on a screen that starts something (a workout, a set).

   Implant: a filled button of md and up is machined, its corners cut at 45°
   (.cy-cut), its label upper case and tracked like a readout. The cut clips
   anything drawn outside the box, so focus shows inside it: a signal ring
   with a ground-coloured gap, legible on bone, acid or graphite alike. */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-[background-color,color,opacity,filter] duration-150 ease-out active:opacity-75 focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_rgb(var(--signal-rgb)),inset_0_0_0_4px_var(--color-bg)] disabled:pointer-events-none disabled:opacity-40 select-none",
  {
    variants: {
      variant: {
        primary: "bg-text text-bg hover:bg-white",
        accent: "bg-accent text-on-accent hover:brightness-110",
        secondary: "bg-surface-2 text-text hover:bg-surface-3",
        outline:
          "bg-transparent text-text shadow-[inset_0_0_0_1px_var(--color-border)] hover:bg-surface",
        ghost: "text-muted hover:bg-surface hover:text-text",
        danger: "bg-danger/10 text-danger hover:bg-danger/15",
      },
      size: {
        // A finger gets 44pt around the smaller sizes (.hb-hit). md is cut
        // when filled, and the cut clips .hb-hit, so on a touch screen it's
        // 44pt itself.
        sm: "hb-hit h-8 px-3 text-[13px]",
        md: "h-10 pointer-coarse:h-11 px-4 text-[13px] font-semibold uppercase tracking-[0.06em]",
        lg: "h-12 px-5 text-[14px] font-semibold uppercase tracking-[0.06em]",
        icon: "hb-hit size-10",
        xl: "h-14 px-6 text-[15px] font-semibold uppercase tracking-[0.06em]",
      },
    },
    compoundVariants: [
      {
        variant: ["primary", "accent", "secondary", "danger"],
        size: ["md", "lg", "xl"],
        className: "cy-cut rounded-none [--cut:9px]",
      },
    ],
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  // `type` defaults to "button": a bare <button> inside a <form> submits it,
  // which is never what these are for unless a caller says so explicitly.
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";

export { buttonVariants };
