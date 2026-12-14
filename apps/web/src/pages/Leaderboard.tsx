import type { LeaderboardEntry, LeaderboardRange } from "@jsflow/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { fetchLeaderboardApi } from "../api/challengesApi";
import { ApiClientError } from "../api/Client";
import { BentoGrid, Tile } from "../components/ui/bento";

const RANGES: { value: LeaderboardRange; label: string }[] = [
  { value: "week", label: "Last 7 days" },
  { value: "month", label: "Last 30 days" },
  { value: "all", label: "All time" },
];

export default function Leaderboard() {
  const [range, setRange] = useState<LeaderboardRange>("all");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loadedRange, setLoadedRange] = useState<LeaderboardRange | null>(null);
  const loading = loadedRange !== range;

  useEffect(() => {
    let alive = true;
    fetchLeaderboardApi(range)
      .then((data) => {
        if (alive) {
          setEntries(data.entries);
          setLoadedRange(range);
        }
      })
      .catch((error: unknown) => {
        if (alive) {
          setLoadedRange(range);
          toast.error(
            error instanceof ApiClientError
              ? error.message
              : "Could not load the leaderboard",
          );
        }
      });
    return () => {
      alive = false;
    };
  }, [range]);

  return (
    <BentoGrid className="py-8">
      <Tile span={12} className="p-5 sm:p-6">
        <h1 className="font-display text-3xl font-bold">Leaderboard</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Ranked by XP earned from solved challenges.
        </p>

        <div
          className="mt-4 flex flex-wrap gap-2"
          role="tablist"
          aria-label="Range"
        >
          {RANGES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={range === option.value}
              onClick={() => setRange(option.value)}
              className={
                range === option.value
                  ? "rounded-control bg-accent px-3 py-1.5 text-xs font-semibold text-white"
                  : "rounded-control bg-slate-200 px-3 py-1.5 text-xs font-semibold dark:bg-slate-700"
              }
            >
              {option.label}
            </button>
          ))}
        </div>
      </Tile>

      {loading ? (
        <Tile span={12} className="p-5">
          <p className="text-sm">Loading leaderboard…</p>
        </Tile>
      ) : entries.length === 0 ? (
        <Tile span={12} className="p-5">
          <p className="text-sm text-slate-500">
            No solvers yet — be the first on the board.
          </p>
        </Tile>
      ) : (
        <Tile span={12} className="overflow-x-auto p-4 sm:p-5">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="py-2 pr-4">#</th>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">XP</th>
                <th className="py-2">Solved</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr
                  key={entry.userId}
                  className="border-b border-slate-100 dark:border-slate-900"
                >
                  <td className="py-2 pr-4">{entry.rank}</td>
                  <td className="py-2 pr-4 font-medium">
                    <Link
                      to={`/profile/${entry.userId}`}
                      className="text-accent hover:underline"
                    >
                      {entry.name}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">{entry.xp}</td>
                  <td className="py-2">{entry.solved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tile>
      )}
    </BentoGrid>
  );
}
