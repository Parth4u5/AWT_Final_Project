import type { Challenge, SubmitChallengeResponse } from "@jsflow/shared";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";

import { fetchChallengeApi, submitChallengeApi } from "../api/challengesApi";
import { ApiClientError } from "../api/Client";
import { Workspace } from "../components/Workspace";
import { AnalyticsEvents, track } from "../utils/analytics";
import { useAuthSession } from "../utils/auth";

export default function ChallengeDetail() {
  const { slug } = useParams();
  const { user } = useAuthSession();
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState("");
  const [result, setResult] = useState<SubmitChallengeResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let alive = true;
    fetchChallengeApi(slug)
      .then((data) => {
        if (!alive) return;
        setChallenge(data);
        setCode(data.starterCode);
      })
      .catch((error: unknown) => {
        if (!alive) return;
        if (error instanceof ApiClientError && error.status === 404) {
          setNotFound(true);
        } else {
          setFailed(true);
          toast.error(
            error instanceof ApiClientError
              ? error.message
              : "Could not load this challenge",
          );
        }
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  const handleSubmit = async () => {
    if (!challenge) return;
    setSubmitting(true);
    try {
      const response = await submitChallengeApi(challenge.slug, { code });
      track(AnalyticsEvents.ChallengeSubmitted, {
        slug: challenge.slug,
        solved: response.grade.solved,
      });
      if (response.grade.solved) {
        track(AnalyticsEvents.ChallengeSolved, { slug: challenge.slug });
      }
      setResult(response);
      if (response.grade.solved && response.grade.xpAwarded > 0) {
        toast.success(`Solved! +${response.grade.xpAwarded} XP`);
      } else if (response.grade.solved) {
        toast.success("Solved!");
      } else {
        toast.error("Not quite — check the test results below");
      }
    } catch (error) {
      toast.error(
        error instanceof ApiClientError ? error.message : "Submission failed",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl py-10">
        <h1 className="font-display text-2xl font-bold">Challenge not found</h1>
        <Link to="/challenges" className="mt-4 inline-block text-sm underline">
          ← All challenges
        </Link>
      </div>
    );
  }

  if (failed) {
    return (
      <div className="mx-auto max-w-3xl py-10">
        <h1 className="font-display text-2xl font-bold">
          Could not load this challenge
        </h1>
        <Link to="/challenges" className="mt-4 inline-block text-sm underline">
          ← All challenges
        </Link>
      </div>
    );
  }

  if (!challenge) {
    return <p className="py-10 text-sm">Loading challenge…</p>;
  }

  return (
    <div className="mx-auto max-w-7xl py-8">
      <Link to="/challenges" className="text-sm underline">
        ← All challenges
      </Link>
      <h1 className="font-display mt-3 text-3xl font-bold">
        {challenge.title}
      </h1>
      <p className="mt-2 max-w-3xl text-sm whitespace-pre-wrap text-slate-600 dark:text-slate-300">
        {challenge.prompt}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        {challenge.difficulty} · {challenge.category} · {challenge.xp} XP
      </p>

      {challenge.hints.length > 0 ? (
        <details className="rounded-card mt-4 max-w-3xl border border-slate-200 p-3 text-sm dark:border-slate-800">
          <summary className="cursor-pointer font-semibold">Hints</summary>
          <ul className="mt-2 list-disc pl-5">
            {challenge.hints.map((hint) => (
              <li key={hint}>{hint}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="mt-6">
        <Workspace
          key={challenge.slug}
          initialCode={challenge.starterCode}
          onCodeChange={setCode}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {user ? (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit()}
            className="rounded-control bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            {submitting ? "Grading…" : "Submit solution"}
          </button>
        ) : (
          <p className="text-sm">
            <Link to="/login" className="underline">
              Sign in
            </Link>{" "}
            to submit your solution and earn XP.
          </p>
        )}
      </div>

      {result ? (
        <section
          aria-label="Grading result"
          className="rounded-card mt-4 max-w-3xl border border-slate-200 p-4 dark:border-slate-800"
        >
          <h2 className="font-semibold">
            {result.grade.solved ? "Solved!" : "Not solved yet"} —{" "}
            {result.grade.passed}/{result.grade.total} tests passed
          </h2>
          {result.grade.error ? (
            <p
              role="alert"
              className="mt-2 text-sm text-red-600 dark:text-red-400"
            >
              {result.grade.error}
            </p>
          ) : null}
          <ul className="mt-2 space-y-1 text-sm">
            {result.grade.results.map((passed, index) => (
              <li key={index}>
                Test {index + 1}: {passed ? "passed ✓" : "failed ✗"}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Score {Math.round(result.grade.score * 100)}% · Attempts{" "}
            {result.progress.attempts}
            {result.grade.xpAwarded > 0
              ? ` · +${result.grade.xpAwarded} XP`
              : ""}
          </p>
        </section>
      ) : null}
    </div>
  );
}
