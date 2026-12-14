import type { PublicProfile } from "@jsflow/shared";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";

import { fetchPublicProfileApi } from "../../src/api/challengesApi";
import { ApiClientError } from "../../src/api/Client";
import { BentoGrid, Tile } from "../../src/components/ui/bento";
import { levelForXp } from "../../src/lib/levels";

/** Public profile (Phase 5, task 5.11) — never exposes email. */
export default function PublicProfilePage() {
  const { userId } = useParams();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchPublicProfileApi(userId)
      .then((data) => {
        if (alive) {
          setProfile(data.user);
          setLoaded(true);
        }
      })
      .catch((error: unknown) => {
        if (alive) {
          setLoaded(true);
          toast.error(
            error instanceof ApiClientError
              ? error.message
              : "Could not load this profile",
          );
        }
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  if (!loaded) {
    return (
      <BentoGrid className="py-8">
        <Tile span={12} className="p-5">
          <p className="text-sm text-slate-500">Loading profile…</p>
        </Tile>
      </BentoGrid>
    );
  }

  if (!profile) {
    return (
      <BentoGrid className="py-8">
        <Tile span={12} className="p-6">
          <h1 className="font-display text-3xl font-bold">Profile not found</h1>
          <p className="mt-2 text-sm text-slate-500">
            This user may not exist.{" "}
            <Link to="/leaderboard" className="text-accent underline">
              Back to the leaderboard
            </Link>
          </p>
        </Tile>
      </BentoGrid>
    );
  }

  const level = levelForXp(profile.stats.xp);

  return (
    <BentoGrid className="py-8">
      <Tile span={8} tabletSpan={6} className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold">{profile.name}</h1>
            <p className="mt-1 text-sm text-slate-500">
              Member since{" "}
              {new Date(profile.createdAt).toLocaleDateString(undefined, {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              profile.role === "admin"
                ? "bg-accent-soft text-cyan-900 dark:bg-cyan-950 dark:text-cyan-200"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {profile.role}
          </span>
        </div>

        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
          {profile.bio || "No bio yet."}
        </p>
      </Tile>

      <Tile span={3} tabletSpan={3} className="p-6">
        <p className="mb-1 text-sm text-slate-500">Level</p>
        <p className="font-display text-3xl font-bold">{level.level}</p>
        <div
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
          role="progressbar"
          aria-valuenow={Math.round(level.progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progress to level ${level.level + 1}`}
        >
          <div
            className="bg-accent h-full rounded-full"
            style={{ width: `${Math.round(level.progress * 100)}%` }}
          />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {level.xpToNextLevel} XP to level {level.level + 1}
        </p>
      </Tile>
      <Tile span={3} tabletSpan={3} className="p-6">
        <p className="mb-1 text-sm text-slate-500">Total XP</p>
        <p className="font-display text-3xl font-bold">{profile.stats.xp}</p>
      </Tile>
      <Tile span={3} tabletSpan={3} className="p-6">
        <p className="mb-1 text-sm text-slate-500">Challenges solved</p>
        <p className="font-display text-3xl font-bold">
          {profile.stats.completedChallenges}
        </p>
      </Tile>
      <Tile span={3} tabletSpan={3} className="p-6">
        <p className="mb-1 text-sm text-slate-500">Current streak</p>
        <p className="font-display text-3xl font-bold">
          {profile.stats.streak}
          <span className="text-base font-normal text-slate-500">
            {" "}
            / {profile.stats.longestStreak} best
          </span>
        </p>
      </Tile>

      <Tile span={12} className="p-4">
        <p className="text-sm">
          <Link to="/challenges" className="text-accent underline">
            Solve challenges to climb the leaderboard
          </Link>
        </p>
      </Tile>
    </BentoGrid>
  );
}
