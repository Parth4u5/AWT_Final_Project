import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "../../lib/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-control px-4 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-accent text-white hover:brightness-110",
        secondary:
          "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100",
        ghost: "bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800",
        danger: "bg-state-error text-white",
      },
      size: {
        sm: "px-2 py-1",
        md: "px-4 py-2",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends
    ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
