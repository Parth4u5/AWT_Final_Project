import type { TutorMode, TutorStackFrame } from "@jsflow/shared";
import { useEffect, useRef, useState } from "react";

import { ApiClientError } from "../api/Client";
import { fetchTutorStatus, streamTutorExplain } from "../api/tutorApi";

export interface TutorPanelProps {
  code: string;
  line: number;
  event?: unknown;
  scope?: unknown;
  stack?: readonly TutorStackFrame[] | undefined;
  /** Current engine error message, when the last run failed. */
  error?: string | null | undefined;
}

const BUTTON_CLASS =
  "rounded-control bg-slate-200 px-3 py-1.5 text-xs font-semibold transition hover:bg-slate-300 disabled:opacity-50 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600";
const PRIMARY_CLASS =
  "rounded-control bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50";

/**
 * Functional AI tutor panel (visual polish arrives with the later frontend
 * instruction). Renders nothing until the server reports the tutor enabled.
 */
export function TutorPanel({
  code,
  line,
  event,
  scope,
  stack,
  error,
}: TutorPanelProps) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    let alive = true;
    void fetchTutorStatus().then((status) => {
      if (alive) setEnabled(status?.enabled ?? false);
    });
    return () => {
      alive = false;
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  // A new step/code aborts any in-flight stream; the displayed answer is
  // additionally gated on the step it was asked at (see answerCtx below).
  useEffect(() => {
    abortRef.current?.abort();
  }, [code, line]);

  const [answerCtx, setAnswerCtx] = useState<{
    code: string;
    line: number;
  } | null>(null);
  const answerIsCurrent =
    answerCtx !== null && answerCtx.code === code && answerCtx.line === line;

  const ask = async (mode: TutorMode) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAnswer("");
    setAnswerCtx({ code, line });
    setStreamError(null);
    setStreaming(true);
    // The engine error text itself must reach the model for this mode —
    // the current event alone often doesn't carry it.
    const eventPayload =
      mode === "why-is-this-wrong" && error
        ? {
            ...(event && typeof event === "object" && !Array.isArray(event)
              ? (event as Record<string, unknown>)
              : { event }),
            error,
          }
        : event;
    try {
      await streamTutorExplain(
        {
          code,
          line,
          event: eventPayload ?? undefined,
          scope: scope ?? undefined,
          stack: stack ? [...stack] : undefined,
          question: question.trim() || undefined,
          mode,
        },
        {
          onDelta: (text) => {
            if (mountedRef.current && !controller.signal.aborted) {
              setAnswer((prev) => prev + text);
            }
          },
        },
        controller.signal,
      );
    } catch (caught) {
      if (mountedRef.current && !controller.signal.aborted) {
        setStreamError(
          caught instanceof ApiClientError
            ? caught.message
            : "Tutor request failed",
        );
      }
    } finally {
      if (mountedRef.current && !controller.signal.aborted) {
        setStreaming(false);
      }
    }
  };

  if (!enabled) return null;

  const hasError = typeof error === "string" && error !== "";

  return (
    <section
      aria-label="AI tutor"
      data-tour="tutor"
      className="rounded-card border border-slate-200 p-4 dark:border-slate-800"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-bold tracking-wide uppercase">AI Tutor</h3>
        <button
          type="button"
          disabled={streaming}
          onClick={() => void ask("explain-step")}
          className={PRIMARY_CLASS}
        >
          Explain this step
        </button>
        <button
          type="button"
          disabled={streaming}
          onClick={() => void ask("quiz-me")}
          className={BUTTON_CLASS}
        >
          Quiz me
        </button>
        {hasError ? (
          <button
            type="button"
            disabled={streaming}
            onClick={() => void ask("why-is-this-wrong")}
            className={BUTTON_CLASS}
          >
            Why is this wrong?
          </button>
        ) : null}
      </div>

      <form
        className="mt-2 flex flex-wrap gap-2"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          void ask("explain-step");
        }}
      >
        <input
          aria-label="Ask the tutor a question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about this step…"
          className="rounded-control min-w-48 flex-1 border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-900"
        />
        <button type="submit" disabled={streaming} className={BUTTON_CLASS}>
          Ask
        </button>
      </form>

      {streamError && answerIsCurrent ? (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {streamError}
        </p>
      ) : null}

      {answer && answerIsCurrent ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 rounded-xl border border-slate-300 p-3 text-sm whitespace-pre-wrap dark:border-slate-700"
        >
          {answer}
          {streaming ? "…" : ""}
        </div>
      ) : null}

      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        AI-generated explanation — it can be wrong. The scope, events, and call
        stack shown here are the ground truth.
      </p>
    </section>
  );
}
