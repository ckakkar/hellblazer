import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "flex h-11 w-full min-w-0 rounded-[2px] bg-surface-2 px-3.5 text-base text-text shadow-[inset_0_-1px_0_rgb(var(--signal-rgb)/0.32)] placeholder:text-muted/70 transition-shadow focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_1px_rgb(var(--signal-rgb)/0.8)] disabled:opacity-50 sm:text-[15px]",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";
