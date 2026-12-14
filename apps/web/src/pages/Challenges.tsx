import type { Challenge, Progress } from "@jsflow/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { fetchChallengesApi, fetchProgressApi } from "../api/challengesApi";
import { ApiClientError } from "../api/Client";
import { BentoGrid, Tile } from "../components/ui/bento";
import { useAuthSession } from "../utils/auth";

export default function Challenges() {
  const { user } = useAuthSession();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [progressBySlug, setProgressBySlug] = useState<
    Record<string, Progress>
  >({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await fetchChallengesApi({ limit: 100 });
        if (!alive) return;
        setChallenges(data.challenges);
        if (user) {
          const progress = await fetchProgressApi();
          if (!alive) return;
          const bySlug: Record<string, Progress> = {};
          for (const row of progress.progress) {
            if (row.slug) bySlug[row.slug] = row;
          }
          setProgressBySlug(bySlug);
        }
      } catch (error) {
        if (alive) {
          toast.error(
            error instanceof ApiClientError
              ? error.message
              : "Could not load challenges",
          );
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [user]);

  return (
    <BentoGrid className="py-8">
      <Tile span={12} className="p-5 sm:p-6">
        <h1 className="font-display text-3xl font-bold">Challenges</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
          Solve each program in the playground visualizer, submit it, and earn
          XP. Graded server-side with the same sandboxed engine.
        </p>
      </Tile>

      {loading ? (
        <Tile span={12} className="p-5">
          <p className="text-sm">Loading challenges…</p>
        </Tile>
      ) : challenges.length === 0 ? (
        <Tile span={12} className="p-5">
          <p className="text-sm text-slate-500">No challenges yet.</p>
        </Tile>
      ) : (
        <>
          {challenges.map((challenge) => {
            const progress = progressBySlug[challenge.slug];
            return (
              <Tile
                key={challenge.id}
                asChild
                span={4}
                tabletSpan={3}
                interactive
              >
                <Link
                  to={`/challenges/${challenge.slug}`}
                  className="hover:border-accent/60 block p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-semibold">{challenge.title}</h2>
                    {progress?.status === "solved" ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                        Solved
                      </span>
                    ) : progress ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                        Attempted
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    {challenge.prompt.split("\n")[0]}
                  </p>
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    {challenge.difficulty} · {challenge.category} ·{" "}
                    {challenge.xp} XP
                  </p>
                </Link>
              </Tile>
            );
          })}
        </>
      )}
    </BentoGrid>
  );
}
