import AsciiWave, { type ColorDef } from "@reactbytes/ascii-wave";
import { useSyncExternalStore } from "react";

/**
 * Animated ASCII wave background (@reactbytes/ascii-wave): a grid of
 * glyphs that scales up in waves around the pointer and ripples outward
 * on click, over the page background colour. Theme-aware palette and
 * canvas background so it sits seamlessly behind the bento tiles in
 * both light and dark modes. Decorative only: aria-hidden, no pointer
 * events of its own (the package listens on window), excluded from
 * /embed by the root layout.
 *
 * Owner-requested dynamic effect: this layer intentionally animates
 * even under prefers-reduced-motion (see AsciiBackground.test.tsx).
 */

const LIGHT_PALETTE: ColorDef[] = [
  { type: "solid", value: "#0e7490" },
  { type: "solid", value: "#64748b" },
];

const DARK_PALETTE: ColorDef[] = [
  { type: "solid", value: "#22d3ee" },
  { type: "solid", value: "#94a3b8" },
];

const subscribeDark = (onChange: () => void): (() => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
};

const getDark = (): boolean =>
  document.documentElement.classList.contains("dark");
const getServerDark = (): boolean => false;
const subscribeNothing = (): (() => void) => () => undefined;
const getTrue = (): boolean => true;
const getFalse = (): boolean => false;

export function AsciiBackground() {
  const dark = useSyncExternalStore(subscribeDark, getDark, getServerDark);
  // Mount the wave only after hydration: the package's CJS entrypoint
  // hands SSR an exports object instead of the component, which crashes
  // server rendering — and a decorative canvas has no SSR value anyway.
  const mounted = useSyncExternalStore(subscribeNothing, getTrue, getFalse);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {mounted ? (
        <AsciiWave
          gap={30}
          radiusVmin={36}
          speedIn={0.45}
          speedOut={0.55}
          restScale={0.55}
          minHoverScale={1.3}
          maxHoverScale={3.2}
          waveSpeed={1100}
          waveWidth={170}
          chars="</>{}()[]#$%&*+=?01JS"
          palette={dark ? DARK_PALETTE : LIGHT_PALETTE}
          colorMode
          backgroundColor={dark ? "#020617" : "#f8fafc"}
        />
      ) : null}
    </div>
  );
}
