import type { Progress, Session } from "@jsflow/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { fetchProgressApi } from "../api/challengesApi";
import {
  deleteSessionApi,
  fetchMySessionsApi,
  forkSessionApi,
  updateSessionApi,
} from "../api/sessionsApi";
import { useAuthSession } from "../utils/auth";
import { useConfirm } from "./ui/confirm-context";

/**
 * Player stats, saved sessions, and challenge progress for /dashboard.
 * (Phase 5 sections originally added to the legacy UserDashboard page,
 * which the framework routes no longer render.)
 */
export function DashboardSections() {
  const confirm = useConfirm();
  const { user } = useAuthSession();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);

  const load = async () => {
    try {
      const [sessionsData, progressData] = await Promise.all([
        fetchMySessionsApi({ limit: 100 }),
        fetchProgressApi(),
      ]);
      setSessions(sessionsData.sessions);
      setProgress(progressData.progress);
    } catch {
      // Sections stay empty when the API is unreachable.
    }
  };

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [sessionsData, progressData] = await Promise.all([
          fetchMySessionsApi({ limit: 100 }),
          fetchProgressApi(),
        ]);
        if (!alive) return;
        setSessions(sessionsData.sessions);
        setProgress(progressData.progress);
      } catch {
        // Sections stay empty when the API is unreachable.
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const handleTogglePublic = async (session: Session, isPublic: boolean) => {
    try {
      const updated = await updateSessionApi(session.id, { isPublic });
      setSessions((prev) =>
        prev.map((s) => (s.id === session.id ? updated : s)),
      );
    } catch {
      toast.error("Could not update this session");
    }
  };

  const handleFork = async (session: Session) => {
    try {
      await forkSessionApi(session.id);
      toast.success("Session forked into your library");
      void load();
    } catch {
      toast.error("Could not fork this session");
    }
  };

  const handleDelete = async (session: Session) => {
    if (!(await confirm("Delete this saved session?"))) return;
    try {
      await deleteSessionApi(session.id);
      setSessions((prev) => prev.filter((s) => s.id !== session.id));
      toast.success("Session deleted");
    } catch {
      toast.error("Could not delete this session");
    }
  };

  return (
    <div className="mt-6 space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          { label: "Experience (XP)", value: user?.stats.xp ?? 0 },
          {
            label: "Streak (days)",
            value: user?.stats.streak ?? 0,
            suffix: `best ${user?.stats.longestStreak ?? 0}`,
          },
          {
            label: "Challenges solved",
            value: user?.stats.completedChallenges ?? 0,
          },
        ].map((stat) => (
          <div key={stat.label} className="ui-card px-4 py-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {stat.label}
            </p>
            <p className="font-display mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {stat.value}
              {stat.suffix ? (
                <span className="ml-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {stat.suffix}
                </span>
              ) : null}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="ui-card p-5">
          <h2 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
            My Saved Sessions
          </h2>
          {sessions.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Nothing saved yet — run code above and press “Save session”.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {sessions.map((session) => (
                <li
                  key={session.id}
                  className="rounded-control flex flex-wrap items-center gap-2 bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800"
                >
                  <span className="font-medium">{session.title}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {session.isPublic ? "public" : "private"} ·{" "}
                    {session.stats.views} views · {session.stats.forks} forks
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    <Link
                      to={`/playground?session=${session.slug}`}
                      className="underline"
                    >
                      Open
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleFork(session)}
                      className="underline"
                    >
                      Fork
                    </button>
                    <label className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={session.isPublic}
                        onChange={(e) =>
                          void handleTogglePublic(session, e.target.checked)
                        }
                      />
                      Public
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleDelete(session)}
                      className="text-red-500 underline"
                    >
                      Delete
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ui-card p-5">
          <h2 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
            My Challenge Progress
          </h2>
          {progress.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              No attempts yet —{" "}
              <Link to="/challenges" className="underline">
                browse challenges
              </Link>
              .
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {progress.map((row) => (
                <li
                  key={row.id}
                  className="rounded-control flex flex-wrap items-center gap-2 bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800"
                >
                  <Link
                    to={`/challenges/${row.slug ?? ""}`}
                    className="font-medium underline"
                  >
                    {row.title ?? row.slug ?? "Challenge"}
                  </Link>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {row.status} · {row.attempts} attempts · best{" "}
                    {Math.round(row.bestScore * 100)}% · {row.xpEarned} XP
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
