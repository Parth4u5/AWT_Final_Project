import { ENGINE_VERSION } from "@jsflow/engine";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";

import { fetchSessionBySlugApi } from "../../src/api/sessionsApi";
import { Tile } from "../../src/components/ui/bento";
import { Workspace } from "../../src/components/Workspace";
import { decodeShareCode } from "../../src/lib/share-link";

interface LoadedSession {
  code: string;
  step?: number | undefined;
}

export default function Playground() {
  const [params] = useSearchParams();
  const slug = params.get("session");
  const stepParam = params.get("step");
  const sharedCode = decodeShareCode(params.get("code"));
  const [loaded, setLoaded] = useState<LoadedSession | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let alive = true;
    fetchSessionBySlugApi(slug)
      .then((session) => {
        if (!alive) return;
        const parsedStep =
          stepParam !== null ? Number.parseInt(stepParam, 10) : Number.NaN;
        setLoaded({
          code: session.code,
          // A step index is only meaningful against the event stream it was
          // saved with; on version mismatch fall back to the code alone.
          step:
            session.engineVersion === ENGINE_VERSION &&
            Number.isFinite(parsedStep)
              ? parsedStep
              : undefined,
        });
      })
      .catch(() => {
        if (alive) {
          setFailed(true);
          toast.error("Shared session could not be loaded");
        }
      });
    return () => {
      alive = false;
    };
  }, [slug, stepParam]);

  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-10">
      <Tile
        span={12}
        className="mb-4 flex flex-wrap items-baseline justify-between gap-2 p-4"
      >
        <h1 className="font-display text-xl">Playground</h1>
        <Link
          to="/compare"
          className="text-accent text-sm font-semibold hover:underline dark:text-cyan-300"
        >
          Compare two snippets
        </Link>
      </Tile>
      {slug && !loaded && !failed ? (
        <Tile span={12} className="p-4">
          <p className="text-sm text-slate-500">Loading shared session…</p>
        </Tile>
      ) : (
        <Workspace
          key={slug ?? sharedCode ?? "default"}
          initialCode={loaded?.code ?? sharedCode ?? undefined}
          initialStep={loaded?.step}
        />
      )}
    </main>
  );
}
