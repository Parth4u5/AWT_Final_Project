import { Slot } from "@radix-ui/react-slot";
import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "../../lib/cn";

/**
 * Pure-bento layout primitives.
 *
 * `BentoGrid` is the one page shell: 1 column on mobile, 6 on tablet
 * (`md`), 12 on desktop (`lg`), with a single 16px gutter. `Tile` is the
 * one content surface: spans are resolved through the static lookup maps
 * below (full class strings in source, so Tailwind v4 always generates
 * them — never interpolate a class name).
 */

export type DesktopSpan = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
export type TabletSpan = 1 | 2 | 3 | 4 | 5 | 6;

const DESKTOP_SPAN: Record<DesktopSpan, string> = {
  1: "lg:col-span-1",
  2: "lg:col-span-2",
  3: "lg:col-span-3",
  4: "lg:col-span-4",
  5: "lg:col-span-5",
  6: "lg:col-span-6",
  7: "lg:col-span-7",
  8: "lg:col-span-8",
  9: "lg:col-span-9",
  10: "lg:col-span-10",
  11: "lg:col-span-11",
  12: "lg:col-span-12",
};

const TABLET_SPAN: Record<TabletSpan, string> = {
  1: "md:col-span-1",
  2: "md:col-span-2",
  3: "md:col-span-3",
  4: "md:col-span-4",
  5: "md:col-span-5",
  6: "md:col-span-6",
};

/**
 * Span classes for applying tile spans to components that render their own
 * surface (workspace panels), where wrapping in a `Tile` would double-frame.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function tileSpanClasses(
  span: DesktopSpan,
  tabletSpan?: TabletSpan,
): string {
  return cn(
    "col-span-1",
    TABLET_SPAN[tabletSpan ?? deriveTabletSpan(span)],
    DESKTOP_SPAN[span],
  );
}

/** Sensible tablet default when a tile does not state one explicitly. */
function deriveTabletSpan(span: DesktopSpan): TabletSpan {
  if (span >= 8) return 6;
  if (span >= 4) return 3;
  // Remaining spans are 1–3 by construction.
  return span as TabletSpan;
}

export interface BentoGridProps extends HTMLAttributes<HTMLElement> {
  /** `main` on pages whose root was a `<main>` landmark before the grid. */
  as?: "div" | "main";
  children?: ReactNode;
}

export function BentoGrid({
  as = "div",
  className,
  children,
  ...props
}: BentoGridProps) {
  const Tag = as;
  return (
    <Tag
      className={cn(
        "gap-gutter mx-auto grid w-full max-w-[1600px] grid-cols-1 px-4 sm:px-6 md:grid-cols-6 lg:grid-cols-12 lg:px-10",
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}

export type TileVariant = "default" | "muted" | "accent" | "soft" | "dark";

const TILE_VARIANT: Record<TileVariant, string> = {
  default:
    "border border-slate-200 bg-white shadow-tile dark:border-slate-800 dark:bg-slate-900 dark:shadow-none",
  muted:
    "border border-slate-200 bg-surface-muted shadow-tile dark:border-slate-800 dark:bg-slate-800 dark:shadow-none",
  accent: "border border-transparent bg-accent text-white shadow-tile",
  soft: "border border-cyan-200/60 bg-accent-soft dark:border-cyan-800/40 dark:bg-cyan-950",
  dark: "border border-slate-800 bg-surface-dark text-slate-100 shadow-tile dark:border-slate-700",
};

export type TileElement =
  | "div"
  | "section"
  | "article"
  | "aside"
  | "header"
  | "footer"
  | "nav"
  | "main";

export interface TileProps extends HTMLAttributes<HTMLElement> {
  as?: TileElement;
  /** Desktop (lg) column span out of 12. */
  span?: DesktopSpan;
  /** Tablet (md) column span out of 6; derived from `span` when omitted. */
  tabletSpan?: TabletSpan;
  variant?: TileVariant;
  /** Hover lift — only for tiles that are themselves clickable. */
  interactive?: boolean;
  /** Render the single child with the tile's classes (e.g. a Router Link). */
  asChild?: boolean;
  children?: ReactNode;
}

export function Tile({
  as = "div",
  span = 12,
  tabletSpan,
  variant = "default",
  interactive = false,
  asChild = false,
  className,
  children,
  ...props
}: TileProps) {
  const classes = cn(
    tileSpanClasses(span, tabletSpan),
    "rounded-tile",
    TILE_VARIANT[variant],
    interactive &&
      "duration-200 motion-safe:transition motion-safe:hover:-translate-y-0.5 hover:shadow-tile-hover",
    className,
  );

  if (asChild) {
    return (
      <Slot className={classes} {...props}>
        {children}
      </Slot>
    );
  }

  const Tag = as;
  return (
    <Tag className={classes} {...props}>
      {children}
    </Tag>
  );
}
