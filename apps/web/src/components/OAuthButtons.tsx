import { GitBranch, Globe } from "lucide-react";
import { useEffect, useState } from "react";

import { BASE_URL } from "../api/Client";

interface ProviderFlags {
  google: boolean;
  github: boolean;
}

/**
 * Google/GitHub sign-in buttons (Phase 7, 7.4). Renders nothing until the
 * API reports a configured provider, so unconfigured deployments simply
 * never see dead buttons (same pattern as the tutor status gate).
 */
export function OAuthButtons() {
  const [providers, setProviders] = useState<ProviderFlags | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const res = await fetch(`${BASE_URL}/auth/providers`, {
          credentials: "include",
        });
        if (!res.ok || !alive) return;
        const data = (await res.json()) as ProviderFlags;
        if (alive) setProviders(data);
      } catch {
        // OAuth is optional; stay hidden when the API is unreachable.
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!providers || (!providers.google && !providers.github)) return null;

  const buttonClass =
    "rounded-control inline-flex flex-1 items-center justify-center gap-2 border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

  return (
    <div className="mt-6">
      <p className="text-center text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
        or continue with
      </p>
      <div className="mt-3 flex gap-3">
        {providers.google ? (
          <a href={`${BASE_URL}/auth/oauth/google`} className={buttonClass}>
            <Globe size={16} aria-hidden />
            Google
          </a>
        ) : null}
        {providers.github ? (
          <a href={`${BASE_URL}/auth/oauth/github`} className={buttonClass}>
            <GitBranch size={16} aria-hidden />
            GitHub
          </a>
        ) : null}
      </div>
    </div>
  );
}
