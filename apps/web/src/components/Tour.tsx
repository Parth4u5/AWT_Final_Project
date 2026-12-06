import { X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export const TOUR_SEEN_KEY = "jsflow:tourSeen";

interface TourStep {
  selector: string;
  title: string;
  body: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="editor"]',
    title: "Write code here",
    body: "This is your program. Click a line number in the gutter to set a breakpoint — playback will pause when execution reaches it.",
  },
  {
    selector: '[data-tour="controls"]',
    title: "Run, step, scrub",
    body: "Run executes the program and records every step. Step moves one event at a time, and the timeline slider scrubs the recording in both directions.",
  },
  {
    selector: '[data-tour="graph"]',
    title: "Follow the flow graph",
    body: "Each node is one executed event, linked in the order it happened. The highlighted node is the step you are looking at — the graph follows it as you scrub.",
  },
  {
    selector: '[data-tour="log"]',
    title: "Read the execution log",
    body: "Console output appears here in order. Every line is tied to the exact step that produced it, so you can connect output to the code that caused it.",
  },
  {
    selector: '[data-tour="tutor"]',
    title: "Ask the AI tutor",
    body: "When you are signed in, the tutor can explain the current step in plain words, using your actual scope and call stack as context.",
  },
];

interface TourProps {
  open: boolean;
  onClose: () => void;
}

interface AnchoredStep extends TourStep {
  rect: DOMRect;
}

/**
 * First-run onboarding tour for the workspace (Phase 7, 7.7). Steps whose
 * anchor is not on the page (e.g. the tutor while signed out) are skipped.
 * Completion or dismissal is persisted in localStorage; the workspace Help
 * button replays it at any time.
 */
export function Tour({ open, onClose }: TourProps) {
  const [index, setIndex] = useState(0);
  const [resizeTick, setResizeTick] = useState(0);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // Reset to the first step whenever the tour is (re)opened. This is the
  // React-sanctioned "adjust state during render" pattern.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setIndex(0);
  }

  const measure = useCallback((): AnchoredStep[] => {
    const found: AnchoredStep[] = [];
    for (const step of TOUR_STEPS) {
      const el = document.querySelector(step.selector);
      if (el) found.push({ ...step, rect: el.getBoundingClientRect() });
    }
    return found;
  }, []);

  const steps = useMemo<AnchoredStep[]>(
    () => (open ? measure() : []),
    // resizeTick re-measures anchor positions on window resize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, measure, resizeTick],
  );

  useEffect(() => {
    if (!open) return;
    const onResize = () => setResizeTick((tick) => tick + 1);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  useEffect(() => {
    const step = steps[index];
    if (!step || !open) return;
    document
      .querySelector(step.selector)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [index, open, steps]);

  const finish = useCallback(() => {
    try {
      window.localStorage.setItem(TOUR_SEEN_KEY, "1");
    } catch {
      // Storage unavailable; the tour simply shows again next visit.
    }
    onClose();
  }, [onClose]);

  const step = steps[index];
  const cardStyle = useMemo<React.CSSProperties>(() => {
    if (!step) return { display: "none" };
    const { rect } = step;
    const cardWidth = 320;
    const left = Math.max(
      12,
      Math.min(window.innerWidth - cardWidth - 12, rect.left),
    );
    const below = rect.bottom + window.scrollY + 12;
    const above = rect.top + window.scrollY - 12;
    const placeBelow = below + 220 < window.scrollY + window.innerHeight;
    return {
      position: "absolute",
      left,
      top: placeBelow ? below : above,
      transform: placeBelow ? undefined : "translateY(-100%)",
      width: cardWidth,
      zIndex: 60,
    };
  }, [step]);

  if (!open) return null;

  if (!step) {
    return (
      <div
        role="dialog"
        aria-label="Workspace tour"
        className="ui-card fixed right-4 bottom-4 z-50 w-80 p-4"
      >
        <p className="text-sm text-slate-700 dark:text-slate-200">
          Tour anchors were not found on this page.
        </p>
        <button
          type="button"
          onClick={finish}
          className="rounded-control bg-accent mt-3 px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
        >
          Close
        </button>
      </div>
    );
  }

  const isLast = index === steps.length - 1;

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-label="Workspace tour"
      aria-live="polite"
      className="ui-card p-4"
      style={cardStyle}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
          {step.title}
        </h2>
        <button
          type="button"
          onClick={finish}
          aria-label="Skip tour"
          className="rounded-control p-1 text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X size={16} aria-hidden />
        </button>
      </div>
      <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-200">
        {step.body}
      </p>
      <div className="mt-4 flex items-center justify-between">
        <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
          {index + 1} / {steps.length}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="rounded-control bg-slate-200 px-3 py-1.5 text-xs font-semibold transition hover:bg-slate-300 disabled:opacity-40 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
          >
            Back
          </button>
          {isLast ? (
            <button
              type="button"
              onClick={finish}
              className="rounded-control bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
            >
              Finish
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.min(steps.length - 1, i + 1))}
              className="rounded-control bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
            >
              Next
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
